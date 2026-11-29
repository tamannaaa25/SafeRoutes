import uuid
from datetime import datetime
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc

try:
    from database import get_db
    from models import EmergencyRequest, AmbulanceAssignment, User
    from schemas import EmergencyTriggerRequest, EmergencyStatusUpdateRequest, EmergencyResponse
    from routes.auth import get_current_user, get_optional_user, require_roles
    from services.websocket_manager import manager
except ImportError:
    from backend.database import get_db
    from backend.models import EmergencyRequest, AmbulanceAssignment, User
    from backend.schemas import EmergencyTriggerRequest, EmergencyStatusUpdateRequest, EmergencyResponse
    from backend.routes.auth import get_current_user, get_optional_user, require_roles
    from backend.services.websocket_manager import manager

router = APIRouter(prefix="/emergency", tags=["Emergency SOS & Ambulance Dispatch"])

@router.post("/sos", response_model=EmergencyResponse)
@router.post("/trigger", response_model=EmergencyResponse)
def trigger_emergency_sos(
    req: EmergencyTriggerRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db)
):
    """Triggers an Emergency SOS broadcast with GPS coordinates and generates an SOS tracking UID."""
    emergency_uid = f"SOS-{datetime.utcnow().strftime('%Y')}-{uuid.uuid4().hex[:6].upper()}"

    emergency = EmergencyRequest(
        emergency_uid=emergency_uid,
        user_id=current_user.id if current_user else None,
        contact_name=req.contact_name.strip(),
        contact_phone=req.contact_phone.strip(),
        latitude=req.latitude,
        longitude=req.longitude,
        location_name=req.location_name.strip(),
        emergency_type=req.emergency_type,
        description=req.description.strip() if req.description else "",
        severity=req.severity,
        status="SOS Triggered"
    )
    db.add(emergency)
    db.commit()
    db.refresh(emergency)

    # Real-time WebSocket broadcast to Ambulance teams & Traffic Authorities
    try:
        manager.broadcast_sync(
            "new_sos",
            EmergencyResponse.from_orm(emergency).dict(),
            target_roles=["ambulance", "authority"]
        )
    except Exception as e:
        print(f"[WebSocket Broadcast Error] {e}")

    return emergency

@router.get("/active", response_model=List[EmergencyResponse])
def list_active_emergencies(
    current_user: User = Depends(require_roles(["ambulance", "authority"])),
    db: Session = Depends(get_db)
):
    """Lists all active (unresolved, uncancelled) emergency SOS requests for Ambulance & Authority teams."""
    active_statuses = ("SOS Triggered", "Acknowledged", "Ambulance Assigned", "En Route", "Arrived")
    emergencies = (
        db.query(EmergencyRequest)
        .filter(EmergencyRequest.status.in_(active_statuses))
        .order_by(desc(EmergencyRequest.created_at))
        .all()
    )
    return emergencies

@router.get("/history", response_model=List[EmergencyResponse])
def list_emergency_history(
    limit: int = Query(30, ge=1, le=100),
    current_user: User = Depends(require_roles(["ambulance", "authority"])),
    db: Session = Depends(get_db)
):
    """Lists completed and resolved emergency responses."""
    history = (
        db.query(EmergencyRequest)
        .filter(EmergencyRequest.status.in_(("Completed", "Cancelled")))
        .order_by(desc(EmergencyRequest.updated_at))
        .limit(limit)
        .all()
    )
    return history

@router.get("/{id}", response_model=EmergencyResponse)
def get_emergency_detail(id: int, db: Session = Depends(get_db)):
    """Retrieves full details of an emergency request."""
    emergency = db.query(EmergencyRequest).filter(EmergencyRequest.id == id).first()
    if not emergency:
        raise HTTPException(status_code=404, detail="Emergency request not found")
    return emergency

@router.patch("/{id}/status", response_model=EmergencyResponse)
def update_emergency_status(
    id: int,
    req: EmergencyStatusUpdateRequest,
    current_user: User = Depends(require_roles(["ambulance", "authority"])),
    db: Session = Depends(get_db)
):
    """Updates emergency dispatch progress (Acknowledged, Assigned, En Route, Arrived, Completed)."""
    emergency = db.query(EmergencyRequest).filter(EmergencyRequest.id == id).first()
    if not emergency:
        raise HTTPException(status_code=404, detail="Emergency request not found")

    valid_statuses = ("SOS Triggered", "Acknowledged", "Ambulance Assigned", "En Route", "Arrived", "Completed", "Cancelled")
    if req.status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid emergency status. Must be one of {valid_statuses}")

    emergency.status = req.status
    if req.cancellation_reason:
        emergency.cancellation_reason = req.cancellation_reason

    # If authority or ambulance user is updating or assigning
    if current_user.role in ("ambulance", "authority"):
        assignment = db.query(AmbulanceAssignment).filter(AmbulanceAssignment.emergency_id == emergency.id).first()
        if not assignment:
            assignment = AmbulanceAssignment(
                emergency_id=emergency.id,
                ambulance_user_id=current_user.id,
                vehicle_number=req.vehicle_number or "CHD-EMS-108-ALPHA",
                hospital_destination=req.hospital_destination or "PGIMER Advanced Trauma Centre",
                assigned_at=datetime.utcnow()
            )
            db.add(assignment)
        else:
            if req.vehicle_number:
                assignment.vehicle_number = req.vehicle_number
            if req.hospital_destination:
                assignment.hospital_destination = req.hospital_destination
        
        if req.status == "En Route" and not assignment.en_route_at:
            assignment.en_route_at = datetime.utcnow()
        elif req.status == "Arrived" and not assignment.arrived_at:
            assignment.arrived_at = datetime.utcnow()
        elif req.status == "Completed" and not assignment.completed_at:
            assignment.completed_at = datetime.utcnow()

        if req.notes:
            assignment.notes = req.notes

    db.commit()
    db.refresh(emergency)

    # Real-time WebSocket broadcast of status progression (Acknowledged -> Assigned -> En Route -> Arrived -> Completed)
    try:
        manager.broadcast_sync(
            "emergency_status_update",
            EmergencyResponse.from_orm(emergency).dict()
        )
    except Exception as e:
        print(f"[WebSocket Broadcast Error] {e}")

    return emergency

@router.post("/{id}/cancel", response_model=EmergencyResponse)
def cancel_emergency_sos(
    id: int,
    cancellation_reason: Optional[str] = Query("Accidental activation by user"),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db)
):
    """Allows a citizen to cancel an accidental SOS trigger with reason."""
    emergency = db.query(EmergencyRequest).filter(EmergencyRequest.id == id).first()
    if not emergency:
        raise HTTPException(status_code=404, detail="Emergency request not found")
    
    # If assigned to a user, verify ownership or allow if within 5 minutes
    if emergency.user_id and current_user and current_user.id != emergency.user_id and current_user.role != "authority":
        raise HTTPException(status_code=403, detail="Not authorized to cancel this emergency request")

    emergency.status = "Cancelled"
    emergency.cancellation_reason = cancellation_reason or "Cancelled by user"
    db.commit()
    db.refresh(emergency)

    # Real-time WebSocket broadcast of status progression (Acknowledged -> Assigned -> En Route -> Arrived -> Completed)
    try:
        manager.broadcast_sync(
            "emergency_status_update",
            EmergencyResponse.from_orm(emergency).dict()
        )
    except Exception as e:
        print(f"[WebSocket Broadcast Error] {e}")

    return emergency

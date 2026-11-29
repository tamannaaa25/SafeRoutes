import os
import uuid
import json
from datetime import datetime, timedelta
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy import desc, func

try:
    from database import get_db
    from models import HazardReport, HazardImage, User, Notification
    from schemas import HazardCreateRequest, HazardStatusUpdateRequest, HazardResponse
    from routes.auth import get_current_user, get_optional_user, require_roles
    from services.websocket_manager import manager
except ImportError:
    from backend.database import get_db
    from backend.models import HazardReport, HazardImage, User, Notification
    from backend.schemas import HazardCreateRequest, HazardStatusUpdateRequest, HazardResponse
    from backend.routes.auth import get_current_user, get_optional_user, require_roles
    from backend.services.websocket_manager import manager

router = APIRouter(prefix="/reports", tags=["Hazard Reports"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads", "hazards")
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.post("", response_model=HazardResponse)
def create_hazard_report(
    req: HazardCreateRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db)
):
    """Submits a citizen road hazard report and generates a unique tracking ID."""
    report_uid = f"HZD-{datetime.utcnow().strftime('%Y')}-{uuid.uuid4().hex[:6].upper()}"

    # Duplicate Review Check: flag potential duplicate if similar hazard reported within ~500m in last 7 days
    duplicate_note = ""
    try:
        active_statuses = ("Pending", "Verified", "Assigned", "In Progress")
        potential_duplicate = None
        if req.latitude and req.longitude:
            potential_duplicate = (
                db.query(HazardReport)
                .filter(
                    HazardReport.category == req.category.strip(),
                    HazardReport.status.in_(active_statuses),
                    func.abs(HazardReport.latitude - req.latitude) < 0.005,
                    func.abs(HazardReport.longitude - req.longitude) < 0.005,
                    HazardReport.created_at >= datetime.utcnow() - timedelta(days=7)
                )
                .first()
            )
        if not potential_duplicate and req.location_name:
            potential_duplicate = (
                db.query(HazardReport)
                .filter(
                    HazardReport.category == req.category.strip(),
                    HazardReport.status.in_(active_statuses),
                    HazardReport.location_name.ilike(f"%{req.location_name.strip()}%"),
                    HazardReport.created_at >= datetime.utcnow() - timedelta(days=7)
                )
                .first()
            )
        if potential_duplicate:
            duplicate_note = f"[Potential Duplicate of #{potential_duplicate.report_uid}]"
    except Exception as e:
        print(f"[Duplicate Check Error] {e}")

    report_desc = req.description.strip() if req.description else ""
    if duplicate_note:
        report_desc = f"{duplicate_note} {report_desc}".strip()

    hazard = HazardReport(
        report_uid=report_uid,
        user_id=current_user.id if current_user else None,
        category=req.category.strip(),
        title=req.title.strip(),
        description=report_desc,
        severity=req.severity.capitalize(),
        status="Pending",
        location_name=req.location_name.strip(),
        latitude=req.latitude,
        longitude=req.longitude,
        assigned_department=None,
        upvotes=0
    )
    db.add(hazard)
    db.flush()

    if req.image_url:
        img = HazardImage(
            hazard_id=hazard.id,
            image_url=req.image_url,
            image_type="citizen_upload",
            ai_analysis_json=req.ai_scan_data
        )
        db.add(img)

    db.commit()
    db.refresh(hazard)

    # Real-time WebSocket broadcast of new citizen hazard
    try:
        manager.broadcast_sync(
            "new_hazard",
            HazardResponse.from_orm(hazard).dict(),
            target_roles=["authority", "citizen"]
        )
    except Exception as e:
        print(f"[WebSocket Broadcast Error] {e}")

    return hazard

@router.get("", response_model=List[HazardResponse])
def list_hazard_reports(
    category: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)
):
    """Lists reported road hazards with multi-parameter filtering."""
    query = db.query(HazardReport)
    if category and category.lower() != "all":
        query = query.filter(HazardReport.category.ilike(f"%{category}%"))
    if status and status.lower() != "all":
        query = query.filter(HazardReport.status == status)
    if severity and severity.lower() != "all":
        query = query.filter(HazardReport.severity == severity.capitalize())

    reports = query.order_by(desc(HazardReport.created_at)).offset(offset).limit(limit).all()
    return reports

@router.get("/{id}", response_model=HazardResponse)
def get_hazard_report(id: int, db: Session = Depends(get_db)):
    """Retrieves full details of a specific road hazard report."""
    hazard = db.query(HazardReport).filter(HazardReport.id == id).first()
    if not hazard:
        raise HTTPException(status_code=404, detail="Hazard report not found")
    return hazard

@router.patch("/{id}/status", response_model=HazardResponse)
def update_hazard_status(
    id: int,
    req: HazardStatusUpdateRequest,
    current_user: User = Depends(require_roles(["authority"])),
    db: Session = Depends(get_db)
):
    """Traffic Authority endpoint to verify, assign, update, or resolve a hazard report."""
    hazard = db.query(HazardReport).filter(HazardReport.id == id).first()
    if not hazard:
        raise HTTPException(status_code=404, detail="Hazard report not found")

    valid_statuses = ("Pending", "Verified", "Assigned", "In Progress", "Resolved", "Rejected")
    if req.status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {valid_statuses}")

    hazard.status = req.status
    if req.status in ("Verified", "Resolved") or not hazard.verified_by_id:
        hazard.verified_by_id = current_user.id
    if req.assigned_department:
        hazard.assigned_department = req.assigned_department
    if req.resolution_notes:
        hazard.resolution_notes = req.resolution_notes

    hazard.updated_at = datetime.utcnow()

    # Notify the citizen if the report was tied to an authenticated citizen account
    if hazard.user_id:
        try:
            notif = Notification(
                user_id=hazard.user_id,
                title=f"Hazard Update: {hazard.report_uid}",
                message=f"Your hazard report '{hazard.title}' at {hazard.location_name} was updated to '{req.status}' by {current_user.full_name or 'Traffic Authority'}.",
                notification_type="hazard_update",
                reference_id=str(hazard.id),
                is_read=False,
                created_at=datetime.utcnow()
            )
            db.add(notif)
        except Exception as notif_err:
            print(f"[Notification Error] Failed to create citizen notification: {notif_err}")

    db.commit()
    db.refresh(hazard)

    # Real-time WebSocket broadcast of hazard verification or status update
    try:
        manager.broadcast_sync(
            "hazard_status_update",
            HazardResponse.from_orm(hazard).dict()
        )
    except Exception as e:
        print(f"[WebSocket Broadcast Error] {e}")

    return hazard

@router.post("/{id}/upvote")
def upvote_hazard_report(id: int, db: Session = Depends(get_db)):
    """Allows citizens to upvote a verified hazard report to elevate civic priority."""
    hazard = db.query(HazardReport).filter(HazardReport.id == id).first()
    if not hazard:
        raise HTTPException(status_code=404, detail="Hazard report not found")
    hazard.upvotes = (hazard.upvotes or 0) + 1
    db.commit()
    return {"success": True, "hazard_id": hazard.id, "total_upvotes": hazard.upvotes}

@router.post("/upload-photo")
async def upload_hazard_photo(file: UploadFile = File(...)):
    """Uploads an image file and returns a static URL."""
    ext = os.path.splitext(file.filename)[1].lower() or ".jpg"
    safe_name = f"hazard_{uuid.uuid4().hex[:12]}{ext}"
    dest_path = os.path.join(UPLOAD_DIR, safe_name)
    content = await file.read()
    with open(dest_path, "wb") as f:
        f.write(content)
    return {
        "success": True,
        "image_url": f"/uploads/hazards/{safe_name}",
        "filename": safe_name
    }

import os
import uuid
from datetime import datetime
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import desc

try:
    from database import get_db
    from models import Complaint, ComplaintUpdate, User
    from schemas import ComplaintCreateRequest, ComplaintStatusUpdateRequest, ComplaintResponse
    from routes.auth import get_current_user, get_optional_user, require_roles
    from services.websocket_manager import manager
except ImportError:
    from backend.database import get_db
    from backend.models import Complaint, ComplaintUpdate, User
    from backend.schemas import ComplaintCreateRequest, ComplaintStatusUpdateRequest, ComplaintResponse
    from backend.routes.auth import get_current_user, get_optional_user, require_roles
    from backend.services.websocket_manager import manager

router = APIRouter(prefix="/complaints", tags=["Complaint Management"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads", "complaints")
os.makedirs(UPLOAD_DIR, exist_ok=True)

@router.post("", response_model=ComplaintResponse)
def create_complaint(
    req: ComplaintCreateRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db)
):
    """Registers a citizen grievance/complaint and generates a unique tracking ID."""
    tracking_id = f"CMP-{datetime.utcnow().strftime('%Y')}-{uuid.uuid4().hex[:6].upper()}"

    complaint = Complaint(
        tracking_id=tracking_id,
        user_id=current_user.id if current_user else None,
        title=req.title.strip(),
        category=req.category.strip(),
        description=req.description.strip(),
        location_name=req.location_name.strip(),
        latitude=req.latitude,
        longitude=req.longitude,
        priority=req.priority.capitalize(),
        status="Submitted",
        before_image_url=req.before_image_url
    )
    db.add(complaint)
    db.flush()

    # Initial timeline entry
    initial_update = ComplaintUpdate(
        complaint_id=complaint.id,
        updated_by_user_id=current_user.id if current_user else None,
        status_from=None,
        status_to="Submitted",
        remarks="Complaint registered by citizen and queued for departmental review."
    )
    db.add(initial_update)
    db.commit()
    db.refresh(complaint)

    # Broadcast new complaint to Traffic Authority
    try:
        manager.broadcast_sync(
            "new_complaint",
            ComplaintResponse.from_orm(complaint).dict(),
            target_roles=["authority"]
        )
    except Exception as e:
        print(f"[WebSocket Broadcast Error] {e}")

    return complaint

@router.get("", response_model=List[ComplaintResponse])
def list_complaints(
    category: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)
):
    """Lists registered complaints with filtering options."""
    query = db.query(Complaint)
    if category and category.lower() != "all":
        query = query.filter(Complaint.category.ilike(f"%{category}%"))
    if status and status.lower() != "all":
        query = query.filter(Complaint.status == status)
    if priority and priority.lower() != "all":
        query = query.filter(Complaint.priority == priority.capitalize())

    complaints = query.order_by(desc(Complaint.created_at)).offset(offset).limit(limit).all()
    return complaints

@router.get("/track/{tracking_id}", response_model=ComplaintResponse)
def track_complaint_by_id(tracking_id: str, db: Session = Depends(get_db)):
    """Public tracking endpoint allowing citizens to check complaint status by tracking ID."""
    complaint = db.query(Complaint).filter(Complaint.tracking_id == tracking_id.strip().upper()).first()
    if not complaint:
        raise HTTPException(status_code=404, detail=f"Complaint '{tracking_id}' not found.")
    return complaint

@router.get("/{id}", response_model=ComplaintResponse)
def get_complaint(id: int, db: Session = Depends(get_db)):
    """Retrieves full details and timeline history for a specific complaint."""
    complaint = db.query(Complaint).filter(Complaint.id == id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")
    return complaint

@router.patch("/{id}/status", response_model=ComplaintResponse)
def update_complaint_status(
    id: int,
    req: ComplaintStatusUpdateRequest,
    current_user: User = Depends(require_roles(["authority"])),
    db: Session = Depends(get_db)
):
    """Traffic Authority endpoint to update complaint status, priority, department, and attach resolution proof."""
    complaint = db.query(Complaint).filter(Complaint.id == id).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    old_status = complaint.status
    valid_statuses = ("Submitted", "In Review", "Assigned", "In Progress", "Resolved", "Rejected")
    if req.status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {valid_statuses}")

    complaint.status = req.status
    if req.priority:
        complaint.priority = req.priority.capitalize()
    if req.assigned_department:
        complaint.assigned_department = req.assigned_department
    if req.authority_remarks:
        complaint.authority_remarks = req.authority_remarks
    if req.after_image_url:
        complaint.after_image_url = req.after_image_url

    # Record in complaint_updates history table
    update_record = ComplaintUpdate(
        complaint_id=complaint.id,
        updated_by_user_id=current_user.id,
        status_from=old_status,
        status_to=req.status,
        remarks=req.authority_remarks or f"Status transitioned to '{req.status}' by {current_user.full_name}",
        proof_image_url=req.after_image_url
    )
    db.add(update_record)
    db.commit()
    db.refresh(complaint)

    # Broadcast complaint status update to all connected clients
    try:
        manager.broadcast_sync(
            "complaint_status_update",
            ComplaintResponse.from_orm(complaint).dict()
        )
    except Exception as e:
        print(f"[WebSocket Broadcast Error] {e}")

    return complaint

@router.post("/upload-proof")
async def upload_complaint_photo(file: UploadFile = File(...)):
    """Uploads a complaint before/after photo and returns a static URL."""
    ext = os.path.splitext(file.filename)[1].lower() or ".jpg"
    safe_name = f"comp_{uuid.uuid4().hex[:12]}{ext}"
    dest_path = os.path.join(UPLOAD_DIR, safe_name)
    content = await file.read()
    with open(dest_path, "wb") as f:
        f.write(content)
    return {
        "success": True,
        "image_url": f"/uploads/complaints/{safe_name}",
        "filename": safe_name
    }

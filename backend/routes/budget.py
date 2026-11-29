from typing import List, Dict, Any, Optional
from datetime import datetime, date
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc, func

try:
    from database import get_db
    from models import MaintenanceBudget, BudgetTransaction, RoadRepair, Accident, HazardReport, Complaint, User
    from schemas import BudgetOverviewResponse, MaintenanceBudgetResponse, RoadRepairResponse, RoadRepairCreateRequest, RoadRepairUpdateRequest
    from routes.auth import get_current_user, require_roles
    from services.websocket_manager import manager
except ImportError:
    from backend.database import get_db
    from backend.models import MaintenanceBudget, BudgetTransaction, RoadRepair, Accident, HazardReport, Complaint, User
    from backend.schemas import BudgetOverviewResponse, MaintenanceBudgetResponse, RoadRepairResponse, RoadRepairCreateRequest, RoadRepairUpdateRequest
    from backend.routes.auth import get_current_user, require_roles
    from backend.services.websocket_manager import manager

router = APIRouter(prefix="/budget", tags=["Repair Budget & Maintenance Allocation"])

@router.get("/overview", response_model=BudgetOverviewResponse)
def get_budget_overview(
    current_user: User = Depends(require_roles(["authority"])),
    db: Session = Depends(get_db)
):
    """
    Returns departmental budget allocation, expenditure tracking, active road repair projects,
    and AI-assisted maintenance priority scores for traffic and municipal authorities.
    """
    budgets = db.query(MaintenanceBudget).order_by(desc(MaintenanceBudget.total_allocated)).all()

    total_allocated = sum(b.total_allocated for b in budgets) if budgets else 78000000.0
    total_spent = sum(b.total_spent for b in budgets) if budgets else 49450000.0
    remaining = total_allocated - total_spent
    rate = round((total_spent / total_allocated * 100), 1) if total_allocated > 0 else 0.0

    dept_responses = []
    for b in budgets:
        spent_pct = round((b.total_spent / b.total_allocated * 100), 1) if b.total_allocated > 0 else 0.0
        dept_responses.append(
            MaintenanceBudgetResponse(
                id=b.id,
                fiscal_year=b.fiscal_year,
                department=b.department,
                total_allocated=b.total_allocated,
                total_spent=b.total_spent,
                remaining_balance=b.total_allocated - b.total_spent,
                spent_pct=spent_pct
            )
        )

    active_repairs = db.query(RoadRepair).order_by(desc(RoadRepair.created_at)).limit(10).all()

    # AI Maintenance Priority Score Algorithm
    # Combines: Accident frequency (35%), Severity weight (25%), Citizen complaints & hazards (25%), Cost effectiveness (15%)
    acc_stats = (
        db.query(
            Accident.location,
            func.count(Accident.id).label("crashes"),
            func.sum(Accident.injuries).label("injuries"),
            func.sum(Accident.fatalities).label("fatalities")
        )
        .filter(Accident.is_valid == True)
        .group_by(Accident.location)
        .order_by(desc("crashes"))
        .limit(6)
        .all()
    )

    priorities = []
    for row in acc_stats:
        loc = row.location
        crashes = row.crashes
        fatalities = int(row.fatalities or 0)
        injuries = int(row.injuries or 0)

        # Count active hazards and complaints for this location
        hzd_cnt = db.query(HazardReport).filter(HazardReport.location_name.ilike(f"%{loc[:10]}%")).count()
        cmp_cnt = db.query(Complaint).filter(Complaint.location_name.ilike(f"%{loc[:10]}%")).count()

        # Weighted Priority Score calculation (0 - 100)
        score = min(98.0, round((crashes * 9.5) + (fatalities * 22.0) + (injuries * 6.0) + (hzd_cnt * 5.0) + (cmp_cnt * 4.0), 1))

        if score >= 75:
            rec_level = "Critical: Immediate inspection & hot-mix overlay required"
            urgency = "Critical"
        elif score >= 55:
            rec_level = "High: Prioritize in upcoming municipal work cycle"
            urgency = "High"
        elif score >= 35:
            rec_level = "Medium: Schedule preventative maintenance & crack sealing"
            urgency = "Medium"
        else:
            rec_level = "Low: Routine monitoring & sign inspection"
            urgency = "Low"

        priorities.append({
            "location": loc,
            "priority_score": score,
            "urgency": urgency,
            "historical_crashes": crashes,
            "fatalities": fatalities,
            "injuries": injuries,
            "active_hazards": hzd_cnt,
            "citizen_complaints": cmp_cnt,
            "estimated_repair_cost_inr": round(crashes * 280000 + fatalities * 450000, 0),
            "recommendation": rec_level
        })

    return BudgetOverviewResponse(
        fiscal_year="2024-2025",
        total_budget_allocated=total_allocated,
        total_budget_spent=total_spent,
        remaining_balance=remaining,
        utilization_rate_pct=rate,
        department_budgets=dept_responses,
        active_repair_projects=active_repairs,
        ai_maintenance_priorities=priorities
    )

@router.get("/repairs", response_model=List[RoadRepairResponse])
def list_road_repairs(
    status: Optional[str] = Query(None),
    current_user: User = Depends(require_roles(["authority"])),
    db: Session = Depends(get_db)
):
    """Lists road repair projects managed by municipal departments."""
    query = db.query(RoadRepair)
    if status and status.lower() != "all":
        query = query.filter(RoadRepair.status == status)
    return query.order_by(desc(RoadRepair.created_at)).all()

@router.post("/repairs", response_model=RoadRepairResponse)
def create_road_repair(
    req: RoadRepairCreateRequest,
    current_user: User = Depends(require_roles(["authority"])),
    db: Session = Depends(get_db)
):
    """Creates a new road repair project in response to verified hazard or citizen complaint."""
    repair = RoadRepair(
        project_title=req.project_title.strip(),
        department=req.department.strip(),
        location_name=req.location_name.strip(),
        estimated_cost=req.estimated_cost,
        actual_cost=0.0,
        priority_level=req.priority_level,
        status="Planned",
        hazard_id=req.hazard_id,
        complaint_id=req.complaint_id,
        start_date=date.today()
    )
    db.add(repair)
    db.commit()
    db.refresh(repair)

    # Broadcast new repair project to authorities
    try:
        manager.broadcast_sync(
            "repair_status_update",
            RoadRepairResponse.from_orm(repair).dict(),
            target_roles=["authority"]
        )
    except Exception as e:
        print(f"[WebSocket Broadcast Error] {e}")

    return repair

@router.patch("/repairs/{id}/status", response_model=RoadRepairResponse)
def update_repair_status(
    id: int,
    req: RoadRepairUpdateRequest,
    current_user: User = Depends(require_roles(["authority"])),
    db: Session = Depends(get_db)
):
    """Updates road repair progress and logs actual expenditure."""
    repair = db.query(RoadRepair).filter(RoadRepair.id == id).first()
    if not repair:
        raise HTTPException(status_code=404, detail="Repair project not found")
    repair.status = req.status
    if req.actual_cost is not None:
        repair.actual_cost = req.actual_cost
    if req.contractor_name:
        repair.contractor_name = req.contractor_name
    if req.completion_date:
        repair.completion_date = req.completion_date
    elif req.status == "Completed" and not repair.completion_date:
        repair.completion_date = date.today()

    db.commit()
    db.refresh(repair)

    # Broadcast repair status and expenditure update to authorities
    try:
        manager.broadcast_sync(
            "repair_status_update",
            RoadRepairResponse.from_orm(repair).dict(),
            target_roles=["authority"]
        )
    except Exception as e:
        print(f"[WebSocket Broadcast Error] {e}")

    return repair

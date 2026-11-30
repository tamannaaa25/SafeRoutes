from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import Optional

try:
    from database import get_db
    from models import User
    from schemas import AIInsightsRequest, AIInsightResponse
    from routes.auth import get_optional_user, require_roles
    from services.gemini_service import generate_safety_insights
except ImportError:
    from backend.database import get_db
    from backend.models import User
    from backend.schemas import AIInsightsRequest, AIInsightResponse
    from backend.routes.auth import get_optional_user, require_roles
    from backend.services.gemini_service import generate_safety_insights

router = APIRouter(prefix="/ai", tags=["AI Safety Insights"])

@router.post("/insights", response_model=AIInsightResponse)
def get_ai_safety_insights(
    req: AIInsightsRequest = AIInsightsRequest(),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db)
):
    """
    Generates or retrieves database-grounded road safety recommendations.
    Uses Google Gemini AI with seamless automatic fallback to a deterministic
    rule-based engine when Gemini is unconfigured or rate-limited.
    """
    return generate_safety_insights(
        db,
        dataset_id=req.dataset_id,
        severity_filter=req.severity_filter or "All",
        force_regenerate=req.regenerate or False,
        force_fallback=req.force_fallback or False
    )

@router.get("/recommendations", response_model=AIInsightResponse)
def get_saved_recommendations(
    dataset_id: Optional[int] = None,
    severity_filter: str = "All",
    db: Session = Depends(get_db)
):
    """Retrieves saved/persisted safety recommendations for quick dashboard load."""
    return generate_safety_insights(
        db,
        dataset_id=dataset_id,
        severity_filter=severity_filter,
        force_regenerate=False
    )

@router.post("/regenerate", response_model=AIInsightResponse)
def regenerate_ai_recommendations(
    req: AIInsightsRequest = AIInsightsRequest(),
    current_user: User = Depends(require_roles(["authority"])),
    db: Session = Depends(get_db)
):
    """Protected Traffic Authority endpoint to force fresh AI recommendation synthesis."""
    return generate_safety_insights(
        db,
        dataset_id=req.dataset_id,
        severity_filter=req.severity_filter or "All",
        force_regenerate=True
    )


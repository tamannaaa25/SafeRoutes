from fastapi import APIRouter, Depends, HTTPException, status, Header
from sqlalchemy.orm import Session
from typing import Optional, List
from datetime import datetime

try:
    from database import get_db
    from models import User
    from schemas import UserRegisterRequest, UserLoginRequest, UserResponse, TokenResponse
    from services.auth_service import hash_password, verify_password, create_access_token, decode_access_token
except ImportError:
    from backend.database import get_db
    from backend.models import User
    from backend.schemas import UserRegisterRequest, UserLoginRequest, UserResponse, TokenResponse
    from backend.services.auth_service import hash_password, verify_password, create_access_token, decode_access_token

router = APIRouter(prefix="/auth", tags=["Authentication & RBAC"])

def get_current_user(authorization: Optional[str] = Header(None), db: Session = Depends(get_db)) -> User:
    """Extracts and validates JWT Bearer token from request Authorization header."""
    if not authorization or not authorization.strip().lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization Bearer token is missing or invalid",
            headers={"WWW-Authenticate": "Bearer"},
        )
    parts = authorization.strip().split(maxsplit=1)
    if len(parts) < 2 or not parts[1].strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization Bearer token is missing or invalid",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = parts[1].strip()
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token is expired or signature could not be verified",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id = payload.get("sub")
    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account does not exist or has been disabled",
        )
    return user

def get_optional_user(authorization: Optional[str] = Header(None), db: Session = Depends(get_db)) -> Optional[User]:
    """Soft auth check: returns User if valid token present, otherwise None."""
    if not authorization or not authorization.strip().lower().startswith("bearer "):
        return None
    parts = authorization.strip().split(maxsplit=1)
    if len(parts) < 2 or not parts[1].strip():
        return None
    token = parts[1].strip()
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        return None
    try:
        user_id = payload.get("sub")
        return db.query(User).filter(User.id == int(user_id)).first()
    except Exception:
        return None

def require_roles(allowed_roles: List[str]):
    """Role-based authorization guard generator."""
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: Role '{current_user.role}' does not have permission for this resource (requires: {allowed_roles})",
            )
        return current_user
    return role_checker

@router.post("/register", response_model=TokenResponse)
def register_user(req: UserRegisterRequest, db: Session = Depends(get_db)):
    """Registers a new user (Citizen, Ambulance, or Authority with badge)."""
    email_clean = req.email.strip().lower()
    existing = db.query(User).filter(User.email == email_clean).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="An account with this email already exists")

    role_clean = req.role.strip().lower()
    if role_clean not in ("authority", "citizen", "ambulance"):
        role_clean = "citizen"

    user = User(
        email=email_clean,
        password_hash=hash_password(req.password),
        full_name=req.full_name.strip(),
        role=role_clean,
        phone=req.phone.strip() if req.phone else None,
        department=req.department.strip() if req.department else None,
        badge_id=req.badge_id.strip() if req.badge_id else None,
        is_active=True
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": str(user.id), "email": user.email, "role": user.role})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user
    }

@router.post("/login", response_model=TokenResponse)
def login_user(req: UserLoginRequest, db: Session = Depends(get_db)):
    """Authenticates a user via email and password, issuing a signed JWT."""
    email_clean = req.email.strip().lower()
    user = db.query(User).filter(User.email == email_clean).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated")

    token = create_access_token({"sub": str(user.id), "email": user.email, "role": user.role})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user
    }

@router.get("/me", response_model=UserResponse)
def get_profile(current_user: User = Depends(get_current_user)):
    """Returns the authenticated user profile."""
    return current_user

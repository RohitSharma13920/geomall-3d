from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models.user import User
from app.schemas.auth import AuthResponse, SendOTPRequest, VerifyOTPRequest
from app.services.auth_service import (
    create_access_token,
    create_otp_record,
    send_real_otp_email,
    verify_otp_and_get_user,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
security = HTTPBearer()

# Temporary store for pending full_name before OTP verification
_pending_names: dict[str, str] = {}


@router.post("/send-otp")
async def send_otp(payload: SendOTPRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    if payload.full_name:
        _pending_names[email] = payload.full_name.strip()

    otp_code = create_otp_record(db, email)
    try:
        await send_real_otp_email(email, otp_code)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Email bhejne mein error aaya: {str(exc)}",
        )

    return {"message": f"Asli verification code {email} par bhej diya gaya hai."}


@router.post("/verify-otp", response_model=AuthResponse)
def verify_otp(payload: VerifyOTPRequest, db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    pending_name = _pending_names.pop(email, None)

    user = verify_otp_and_get_user(db, email, payload.otp_code.strip(), pending_name)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Galat ya expired OTP code. Kripya dobara check karein.",
        )

    token = create_access_token(user)
    return AuthResponse(
        access_token=token,
        user={
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "is_verified": user.is_verified,
        },
    )


@router.get("/me")
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
):
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
        )
        user_id = int(payload.get("sub"))
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session token")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "is_verified": user.is_verified,
    }
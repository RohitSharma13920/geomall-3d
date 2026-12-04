from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import secrets
import aiosmtplib
import jwt
from sqlalchemy.orm import Session
from app.config import settings
from app.models.user import EmailOTP, User


def generate_otp_code() -> str:
    return f"{secrets.randbelow(1000000):06d}"


async def send_real_otp_email(recipient_email: str, otp_code: str) -> None:
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        raise ValueError("SMTP_USER aur SMTP_PASSWORD backend/.env mein set nahi hain.")

    message = EmailMessage()
    message["From"] = f"{settings.APP_NAME} <{settings.SMTP_USER}>"
    message["To"] = recipient_email
    message["Subject"] = f"{otp_code} is your {settings.APP_NAME} Verification Code"

    html_body = f"""
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #0284c7; margin-bottom: 8px;">{settings.APP_NAME} Verification</h2>
        <p style="color: #334155; font-size: 15px;">Use the verification code below to sign in to your account:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #0f172a; background: #f1f5f9; padding: 14px; text-align: center; border-radius: 8px; margin: 18px 0;">
            {otp_code}
        </div>
        <p style="color: #64748b; font-size: 13px;">This code is valid for 5 minutes. If you did not request this, please ignore this email.</p>
    </div>
    """
    message.set_content(f"Your {settings.APP_NAME} verification code is: {otp_code} (Valid for 5 minutes).")
    message.add_alternative(html_body, subtype="html")

    await aiosmtplib.send(
        message,
        hostname=settings.SMTP_HOST,
        port=settings.SMTP_PORT,
        start_tls=True,
        username=settings.SMTP_USER,
        password=settings.SMTP_PASSWORD,
    )


def create_otp_record(db: Session, email: str) -> str:
    # Purane unused OTPs ko invalidate kar do
    db.query(EmailOTP).filter(EmailOTP.email == email, EmailOTP.is_used == False).update({"is_used": True})
    code = generate_otp_code()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)
    otp_entry = EmailOTP(email=email, otp_code=code, expires_at=expires_at, is_used=False)
    db.add(otp_entry)
    db.commit()
    return code


def verify_otp_and_get_user(db: Session, email: str, otp_code: str, full_name: str | None = None) -> User | None:
    record = (
        db.query(EmailOTP)
        .filter(
            EmailOTP.email == email,
            EmailOTP.otp_code == otp_code,
            EmailOTP.is_used == False,
        )
        .order_by(EmailOTP.id.desc())
        .first()
    )
    if not record:
        return None

    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) > expires_at:
        record.is_used = True
        db.commit()
        return None

    record.is_used = True
    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            email=email,
            full_name=full_name or email.split("@")[0],
            is_verified=True,
            auth_provider="email_otp",
        )
        db.add(user)
    else:
        user.is_verified = True
        if full_name:
            user.full_name = full_name

    db.commit()
    db.refresh(user)
    return user


def create_access_token(user: User) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "exp": expire,
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)
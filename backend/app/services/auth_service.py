import asyncio
import hashlib
import logging
from typing import Optional
import httpx
from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    decode_token,
)
from app.repositories.user_repo import UserRepository
from app.schemas.user import UserCreate, UserResponse, TokenResponse, FirebaseLoginRequest
from app.services.firebase_auth_service import FirebaseAuthService, is_synthetic_phone_email

logger = logging.getLogger(__name__)


async def _sync_firestore_farmer(payload: dict) -> None:
    """Sync farmer profile to Firestore asynchronously with a short timeout guard."""
    try:
        from app.services.firestore_service import FirestoreService

        await asyncio.wait_for(
            asyncio.to_thread(FirestoreService.save_farmer_profile, payload),
            timeout=2.5,
        )
    except Exception as fe:
        logger.warning(f"Firestore farmer sync skipped/timed out cleanly: {fe}")


def _deterministic_phone_from_uid(uid: str) -> str:
    digest = hashlib.sha256((uid or "agrivision").encode("utf-8")).hexdigest()
    digits = "".join(str(int(ch, 16) % 10) for ch in digest[:10])
    return f"+91{digits}"


class AuthService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.user_repo = UserRepository(db)

    async def register(self, user_in: UserCreate) -> TokenResponse:
        """Register a new user and generate authentication + Firebase session tokens."""
        existing_phone = await self.user_repo.get_by_phone(user_in.phone)
        if existing_phone:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A user with this phone number already exists.",
            )

        if user_in.email:
            existing_email = await self.user_repo.get_by_email(user_in.email)
            if existing_email:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="A user with this email address already exists.",
                )

        hashed_password = get_password_hash(user_in.password)
        user = await self.user_repo.create_user(
            full_name=user_in.full_name,
            phone=user_in.phone,
            hashed_password=hashed_password,
            email=user_in.email,
            preferred_language=user_in.preferred_language,
            preferred_theme=user_in.preferred_theme,
            village=user_in.village,
            district=user_in.district,
            state=user_in.state,
            total_acres=user_in.total_acres,
            primary_crops=user_in.primary_crops,
        )

        fb_info = await FirebaseAuthService.ensure_user_and_custom_token(
            email=user.email,
            phone=user.phone,
            full_name=user.full_name,
            password=user_in.password,
            preferred_uid=str(user.id),
        )
        firebase_uid = fb_info["uid"] if fb_info else None
        firebase_custom_token = fb_info["custom_token"] if fb_info else None

        await _sync_firestore_farmer({
            "id": str(user.id),
            "firebase_uid": firebase_uid or str(user.id),
            "full_name": user.full_name,
            "phone": user.phone,
            "email": user.email or "",
            "village": user_in.village or "Gunjalwadi",
            "district": user_in.district or "Sangamner, Ahilyanagar",
            "state": user_in.state or "Maharashtra",
            "total_acres": user_in.total_acres or 5.0,
            "primary_crops": user_in.primary_crops or ["Tomato", "Wheat"],
            "preferred_language": user.preferred_language,
        })

        access_token = create_access_token(
            subject=str(user.id),
            additional_claims={"phone": user.phone, "role": "farmer", "firebase_uid": firebase_uid},
        )
        refresh_token = create_refresh_token(subject=str(user.id))

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=UserResponse.model_validate(user),
            firebase_uid=firebase_uid,
            firebase_custom_token=firebase_custom_token,
        )

    async def login(self, phone: str, password: str) -> TokenResponse:
        """Verify user credentials by phone number or email and issue JWT + Firebase tokens."""
        identifier = phone.strip() if phone else ""
        user = None

        if "@" in identifier:
            user = await self.user_repo.get_by_email(identifier)
        else:
            clean_digits = "".join(c for c in identifier if c.isdigit() or c == "+")
            if clean_digits:
                user = await self.user_repo.get_by_phone(clean_digits)
            if not user:
                user = await self.user_repo.get_by_phone(identifier)
            if not user and len(clean_digits) == 10:
                user = await self.user_repo.get_by_phone(f"+91{clean_digits}")
            if not user:
                user = await self.user_repo.get_by_email(identifier)

        if not user or not verify_password(password, user.hashed_password):
            logger.warning(f"Failed login attempt for identifier: {identifier}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid phone number/email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is deactivated. Please contact support.",
            )

        fb_info = await FirebaseAuthService.ensure_user_and_custom_token(
            email=user.email,
            phone=user.phone,
            full_name=user.full_name,
            password=password,
            preferred_uid=str(user.id),
        )
        firebase_uid = fb_info["uid"] if fb_info else None
        firebase_custom_token = fb_info["custom_token"] if fb_info else None

        access_token = create_access_token(
            subject=str(user.id),
            additional_claims={"phone": user.phone, "role": "farmer", "firebase_uid": firebase_uid},
        )
        refresh_token = create_refresh_token(subject=str(user.id))

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=UserResponse.model_validate(user),
            firebase_uid=firebase_uid,
            firebase_custom_token=firebase_custom_token,
        )

    async def refresh_access_token(self, refresh_token_str: str) -> TokenResponse:
        """Validate refresh token and issue new token pair."""
        payload = decode_token(refresh_token_str)
        if payload.get("type") != "refresh":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type for refresh",
            )

        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token subject",
            )

        user = await self.user_repo.get_by_id(user_id)
        if not user or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account no longer active",
            )

        new_access_token = create_access_token(
            subject=str(user.id),
            additional_claims={"phone": user.phone, "role": "farmer"},
        )
        new_refresh_token = create_refresh_token(subject=str(user.id))

        return TokenResponse(
            access_token=new_access_token,
            refresh_token=new_refresh_token,
            token_type="bearer",
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=UserResponse.model_validate(user),
        )

    async def login_with_firebase(self, req: FirebaseLoginRequest) -> TokenResponse:
        """Authenticate or register farmer via Firebase ID Token."""
        decoded = await FirebaseAuthService.verify_id_token(req.id_token)
        if not decoded:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired Firebase ID token",
                headers={"WWW-Authenticate": "Bearer"},
            )

        uid = str(decoded.get("uid") or decoded.get("user_id") or decoded.get("sub") or "")
        token_email = decoded.get("email")
        raw_email = req.email or token_email
        clean_email = None if is_synthetic_phone_email(raw_email) else raw_email
        name = (req.full_name or decoded.get("name") or "Farmer Kisan").strip()

        raw_phone = req.phone or decoded.get("phone_number") or ""
        clean_phone = "".join(c for c in raw_phone if c.isdigit() or c == "+")[:15]
        if len(clean_phone) < 10:
            clean_phone = _deterministic_phone_from_uid(uid)

        user = None
        if clean_email:
            user = await self.user_repo.get_by_email(clean_email)
        if not user and clean_phone:
            user = await self.user_repo.get_by_phone(clean_phone)

        if not user:
            raw_pwd = req.password or f"firebase_auth_{uid}_{settings.SECRET_KEY[:8]}"
            hashed_pw = get_password_hash(raw_pwd)
            user = await self.user_repo.create_user(
                full_name=name,
                phone=clean_phone,
                hashed_password=hashed_pw,
                email=clean_email,
                preferred_language=req.preferred_language or "en",
                preferred_theme="light",
                village=req.village or "Gunjalwadi",
                district=req.district or "Sangamner, Ahilyanagar",
                state=req.state or "Maharashtra",
                total_acres=req.total_acres or 5.0,
                primary_crops=req.primary_crops or ["Tomato", "Wheat"],
            )

        await _sync_firestore_farmer({
            "id": str(user.id),
            "firebase_uid": uid or str(user.id),
            "full_name": user.full_name,
            "phone": user.phone,
            "email": user.email or "",
            "village": (user.profile.village if user.profile else req.village) or "Gunjalwadi",
            "district": (user.profile.district if user.profile else req.district) or "Sangamner, Ahilyanagar",
            "state": (user.profile.state if user.profile else req.state) or "Maharashtra",
            "total_acres": req.total_acres or 5.0,
            "primary_crops": (user.profile.primary_crops if user.profile else req.primary_crops) or ["Tomato", "Wheat"],
            "preferred_language": user.preferred_language,
        })

        provider = (
            decoded.get("firebase", {}).get("sign_in_provider")
            if isinstance(decoded.get("firebase"), dict)
            else "firebase"
        )
        access_token = create_access_token(
            subject=str(user.id),
            additional_claims={
                "phone": user.phone,
                "role": "farmer",
                "provider": provider or "firebase",
                "firebase_uid": uid,
            },
        )
        refresh_token = create_refresh_token(subject=str(user.id))

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=UserResponse.model_validate(user),
            firebase_uid=uid,
        )

    async def request_password_reset(self, identifier: str) -> dict:
        """Resolve registered farmer email safely and trigger Firebase password reset email."""
        ident = (identifier or "").strip()
        user = None
        email: Optional[str] = None

        if "@" in ident:
            email = ident
            user = await self.user_repo.get_by_email(ident)
        else:
            clean_digits = "".join(c for c in ident if c.isdigit() or c == "+")
            user = await self.user_repo.get_by_phone(clean_digits or ident)
            if not user and len(clean_digits) == 10:
                user = await self.user_repo.get_by_phone(f"+91{clean_digits}")
            if user and user.email and not is_synthetic_phone_email(user.email):
                email = user.email

        if not email or is_synthetic_phone_email(email):
            return {
                "success": True,
                "dispatched": False,
                "message": "If an email address is linked to this account, a Firebase password reset link has been sent. Phone-only accounts should sign in with their registered email or create an email-linked account.",
            }

        api_key = settings.FIREBASE_WEB_API_KEY
        if api_key:
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    res = await client.post(
                        f"https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key={api_key}",
                        json={"requestType": "PASSWORD_RESET", "email": email},
                    )
                    if res.status_code == 200:
                        return {
                            "success": True,
                            "dispatched": True,
                            "message": "Password reset link sent to the registered email address.",
                        }
            except Exception as exc:
                logger.warning(f"Server password reset dispatch failed: {exc}")

        return {
            "success": True,
            "dispatched": False,
            "message": "If an email address is linked to this account, check your inbox or enter your email address directly to trigger Firebase reset.",
        }

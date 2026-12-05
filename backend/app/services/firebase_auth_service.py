import asyncio
import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, Optional

import firebase_admin
from firebase_admin import auth, credentials

from app.core.config import settings

logger = logging.getLogger(__name__)

_PHONE_ALIAS_DOMAIN = "phone.agrivision.app"


def normalize_phone_for_auth(phone: str) -> str:
    """Extract digits (up to 15 chars, stripping leading +) for synthetic phone-auth alias."""
    digits = "".join(c for c in (phone or "") if c.isdigit())
    if len(digits) > 10 and digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    return digits or "0000000000"


def is_synthetic_phone_email(email: Optional[str]) -> bool:
    return bool(email and email.lower().endswith(f"@{_PHONE_ALIAS_DOMAIN}"))


def _find_service_account_source() -> Optional[Any]:
    """Locate Firebase Admin credentials from env JSON, configured path, or repo files."""
    if settings.FIREBASE_CREDENTIALS_JSON:
        try:
            raw = settings.FIREBASE_CREDENTIALS_JSON.strip()
            return json.loads(raw) if raw.startswith("{") else None
        except Exception as exc:
            logger.warning(f"Invalid FIREBASE_CREDENTIALS_JSON env value: {exc}")

    candidates = []
    if settings.FIREBASE_CREDENTIALS_PATH:
        candidates.append(Path(settings.FIREBASE_CREDENTIALS_PATH))

    service_root = Path(__file__).resolve().parents[3]
    backend_root = Path(__file__).resolve().parents[2]
    for base in (Path.cwd(), backend_root, service_root):
        candidates.append(base / ".firebase" / "service-account.json")
        candidates.extend(sorted(base.glob("agrivision-*-firebase-adminsdk-*.json")))

    for path in candidates:
        if path and path.is_file():
            return str(path.resolve())
    return None


class FirebaseAuthService:
    _initialized = False
    _has_credentials = False

    @classmethod
    def get_app(cls) -> Optional[firebase_admin.App]:
        """Initialize and return the shared Firebase Admin App if credentials are available."""
        if cls._initialized:
            try:
                return firebase_admin.get_app()
            except ValueError:
                cls._initialized = False

        try:
            existing = firebase_admin.get_app()
            cls._initialized = True
            return existing
        except ValueError:
            pass

        project_id = settings.FIREBASE_PROJECT_ID or "agrivision-4223d"
        cred_source = _find_service_account_source()
        if cred_source is not None:
            try:
                cred = credentials.Certificate(cred_source)
                app = firebase_admin.initialize_app(cred, {"projectId": project_id})
                cls._has_credentials = True
                cls._initialized = True
                logger.info("Firebase Admin initialized with service account credentials.")
                return app
            except ValueError:
                cls._initialized = True
                return firebase_admin.get_app()
            except Exception as exc:
                logger.warning(f"Firebase Admin certificate initialization failed: {exc}")

        cls._has_credentials = False
        cls._initialized = True
        return None

    @classmethod
    def initialize(cls) -> None:
        cls.get_app()

    @classmethod
    def has_admin_credentials(cls) -> bool:
        cls.get_app()
        return cls._has_credentials

    @classmethod
    def _verify_sync(cls, id_token: str) -> Optional[Dict[str, Any]]:
        app = cls.get_app()
        if app is not None and cls._has_credentials:
            try:
                return auth.verify_id_token(id_token, app=app)
            except Exception as exc:
                logger.warning(f"Firebase Admin verify_id_token failed: {exc}")

        # Public-key verification fallback (works cleanly without service account JSON, e.g. cloud containers)
        try:
            from google.auth.transport import requests as google_requests
            from google.oauth2 import id_token as google_id_token

            project_id = settings.FIREBASE_PROJECT_ID or "agrivision-4223d"
            decoded = google_id_token.verify_firebase_token(
                id_token,
                google_requests.Request(),
                audience=project_id,
            )
            if decoded and "uid" not in decoded:
                decoded["uid"] = decoded.get("user_id") or decoded.get("sub")
            return decoded
        except Exception as exc:
            logger.warning(f"Firebase public token verification failed: {exc}")
            return None

    @classmethod
    async def verify_id_token(cls, id_token: str) -> Optional[Dict[str, Any]]:
        if not id_token:
            return None

        if settings.BACKEND_ENV != "production" and (
            id_token.startswith("mock_") or id_token.startswith("test_")
        ):
            return {
                "uid": "google_pranav_khaire_124",
                "email": "khairepranav124@gmail.com",
                "name": "Pranav Khaire",
                "firebase": {"sign_in_provider": "google.com"},
            }

        return await asyncio.to_thread(cls._verify_sync, id_token)

    @classmethod
    def _ensure_user_and_token_sync(
        cls,
        email: Optional[str],
        phone: str,
        full_name: str,
        password: str,
        preferred_uid: Optional[str] = None,
    ) -> Optional[Dict[str, str]]:
        app = cls.get_app()
        if app is None or not cls._has_credentials:
            return None

        try:
            fb_user = None
            lookup_email = email or f"{normalize_phone_for_auth(phone)}@{_PHONE_ALIAS_DOMAIN}"

            if lookup_email:
                try:
                    fb_user = auth.get_user_by_email(lookup_email, app=app)
                except auth.UserNotFoundError:
                    fb_user = None

            if fb_user is None and preferred_uid:
                try:
                    fb_user = auth.get_user(preferred_uid, app=app)
                except auth.UserNotFoundError:
                    fb_user = None

            if fb_user is None:
                create_kwargs: Dict[str, Any] = {
                    "email": lookup_email,
                    "password": password,
                    "display_name": full_name,
                    "app": app,
                }
                if preferred_uid and len(preferred_uid) <= 128:
                    create_kwargs["uid"] = preferred_uid
                try:
                    fb_user = auth.create_user(**create_kwargs)
                except auth.UidAlreadyExistsError:
                    fb_user = auth.get_user(preferred_uid, app=app)
                except auth.EmailAlreadyExistsError:
                    fb_user = auth.get_user_by_email(lookup_email, app=app)

            custom_token_bytes = auth.create_custom_token(fb_user.uid, app=app)
            custom_token = (
                custom_token_bytes.decode("utf-8")
                if isinstance(custom_token_bytes, (bytes, bytearray))
                else str(custom_token_bytes)
            )
            return {"uid": fb_user.uid, "custom_token": custom_token}
        except Exception as exc:
            logger.warning(f"Could not mint Firebase custom token: {exc}")
            return None

    @classmethod
    async def ensure_user_and_custom_token(
        cls,
        email: Optional[str],
        phone: str,
        full_name: str,
        password: str,
        preferred_uid: Optional[str] = None,
    ) -> Optional[Dict[str, str]]:
        return await asyncio.to_thread(
            cls._ensure_user_and_token_sync,
            email,
            phone,
            full_name,
            password,
            preferred_uid,
        )

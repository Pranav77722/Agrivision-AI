import uuid
import logging
from typing import Optional, Dict, Any
from pydantic import BaseModel
from fastapi import APIRouter, Depends, File, Form, UploadFile, HTTPException, Query, Request, status, Body
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import decode_token, get_current_user_optional, get_current_user
from app.models.user import User
from app.repositories.diagnosis_repo import DiagnosisRepository
from app.schemas.diagnosis import DiagnosisResponse, DiagnosisListResponse
from app.schemas.common import StatusResponse
from app.services.diagnosis_service import DiagnosisService
from app.services.firebase_auth_service import FirebaseAuthService


class DeleteDiagnosisRequest(BaseModel):
    image_url: Optional[str] = None
    explainability_url: Optional[str] = None


async def _extract_firebase_uid(request: Request, explicit_uid: Optional[str] = None) -> Optional[str]:
    if explicit_uid:
        return explicit_uid.strip()
    auth_header = request.headers.get("authorization") or ""
    if not auth_header.lower().startswith("bearer "):
        return None
    raw_token = auth_header.split(" ", 1)[1].strip()
    # Check backend JWT claims first
    try:
        payload = decode_token(raw_token)
        if payload.get("firebase_uid"):
            return str(payload["firebase_uid"])
    except Exception:
        pass
    # Fallback: direct Firebase ID token
    decoded = await FirebaseAuthService.verify_id_token(raw_token)
    if decoded and (decoded.get("uid") or decoded.get("user_id") or decoded.get("sub")):
        return str(decoded.get("uid") or decoded.get("user_id") or decoded.get("sub"))
    return None

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/diagnosis", tags=["Disease Diagnosis"])


@router.post(
    "/",
    response_model=DiagnosisResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Analyze crop image for diseases and pests",
    description="Upload an image of an affected leaf/plant to run ensemble disease classification, severity analysis, pest detection, and generate treatment recommendations."
)
@router.post(
    "/predict",
    response_model=DiagnosisResponse,
    status_code=status.HTTP_201_CREATED,
    include_in_schema=False
)
async def create_diagnosis(
    request: Request,
    image: UploadFile = File(..., description="Crop leaf image (JPG/PNG)"),
    crop_type: Optional[str] = Form("Unknown", description="Optional crop hint (e.g. Tomato, Rice, Wheat, Cotton)"),
    language: Optional[str] = Form("en", description="Target language: en, mr, or hi"),
    cloud_image_url: Optional[str] = Form(None, description="Optional pre-uploaded Cloudinary URL"),
    firebase_uid: Optional[str] = Form(None, description="Optional Firebase Auth UID for Firestore ownership"),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> DiagnosisResponse:
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must be a valid image (JPEG/PNG).",
        )

    file_bytes = await image.read()
    if len(file_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )

    user_id = current_user.id if current_user else None
    resolved_fb_uid = await _extract_firebase_uid(request, firebase_uid)
    user_lang = current_user.preferred_language if (current_user and language == "en") else (language or "en")

    service = DiagnosisService(db)
    try:
        diagnosis = await service.run_full_diagnosis(
            image_bytes=file_bytes,
            filename=image.filename or "crop_leaf.jpg",
            user_id=user_id,
            firebase_uid=resolved_fb_uid,
            crop_type=crop_type,
            language=user_lang,
            cloud_image_url=cloud_image_url,
        )
        return DiagnosisResponse.model_validate(diagnosis)
    except Exception as e:
        from app.ml.disease.leaf_detector import PlantValidationError
        if isinstance(e, PlantValidationError):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "error_code": "NOT_A_PLANT",
                    "is_plant": False,
                    "message": e.message,
                    "detected_object": e.detected_object,
                    "reasons": e.reasons,
                }
            )
        if isinstance(e, ValueError):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
        logger.error(f"Error during diagnosis execution: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while processing the crop diagnostic image.",
        )


@router.post(
    "/validate-image",
    summary="Validate if image is a real plant or crop leaf",
    description="Quickly checks botanical foliage, chlorophyll, chlorosis, and semantic features before full diagnosis."
)
async def validate_crop_image(
    image: UploadFile = File(..., description="Crop leaf image (JPG/PNG)"),
    db: AsyncSession = Depends(get_db)
):
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must be a valid image.",
        )
    file_bytes = await image.read()
    service = DiagnosisService(db)
    result = service.check_is_plant(file_bytes)
    return result


@router.post(
    "/save-to-firestore",
    summary="Save diagnosis to Firebase Firestore",
    description="Save Cloudinary image URL and full model analysis to Firestore collection 'diagnoses'."
)
async def save_diagnosis_to_firestore(payload: Dict[str, Any] = Body(...)):
    from app.services.firestore_service import FirestoreService
    success = FirestoreService.save_diagnosis(payload)
    return {"success": success, "message": "Saved to Firestore successfully" if success else "Failed to save to Firestore"}


@router.get(
    "/",
    response_model=DiagnosisListResponse,
    summary="List past diagnoses",
    description="Retrieve paginated history of plant disease analyses performed by the farmer."
)
async def list_diagnoses(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(10, ge=1, le=50, description="Items per page"),
    crop_type: Optional[str] = Query(None, description="Filter by crop name"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> DiagnosisListResponse:
    repo = DiagnosisRepository(db)
    items, total = await repo.list_for_user(
        user_id=current_user.id,
        page=page,
        page_size=page_size,
        crop_type=crop_type,
    )
    total_pages = (total + page_size - 1) // page_size if total > 0 else 1

    return DiagnosisListResponse(
        items=[DiagnosisResponse.model_validate(i) for i in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get(
    "/{id}",
    response_model=DiagnosisResponse,
    summary="Get diagnosis details",
    description="Retrieve detailed results, recommendations, severity metrics, and Grad-CAM visualization for a specific diagnosis."
)
async def get_diagnosis(
    id: uuid.UUID,
    db: AsyncSession = Depends(get_db)
) -> DiagnosisResponse:
    repo = DiagnosisRepository(db)
    diagnosis = await repo.get(id)
    if not diagnosis:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Diagnosis record not found.",
        )
    return DiagnosisResponse.model_validate(diagnosis)


async def _handle_delete_diagnosis(
    diag_id: str,
    request: Request,
    image_url: Optional[str],
    explainability_url: Optional[str],
    current_user: Optional[User],
    db: AsyncSession,
) -> StatusResponse:
    resolved_fb_uid = await _extract_firebase_uid(request)
    if not current_user and not resolved_fb_uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to delete a diagnosis.",
        )

    service = DiagnosisService(db)
    try:
        result = await service.delete_diagnosis_full(
            diag_id=diag_id,
            requester_sql_user_id=current_user.id if current_user else None,
            requester_firebase_uid=resolved_fb_uid,
            extra_image_url=image_url,
            extra_heatmap_url=explainability_url,
        )
    except PermissionError as pe:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(pe),
        )

    return StatusResponse(
        success=True,
        message=(
            f"Diagnosis deleted (Cloudinary assets removed: {result['cloudinary_deleted_count']}, "
            f"Firestore: {result['firestore_deleted']}, DB: {result['database_deleted']})."
        ),
    )


@router.delete(
    "/{id}",
    response_model=StatusResponse,
    summary="Delete diagnosis record and cloud media",
    description="Delete a diagnosis record along with its Cloudinary image/heatmap and Firestore document."
)
async def delete_diagnosis(
    id: str,
    request: Request,
    image_url: Optional[str] = Query(None),
    explainability_url: Optional[str] = Query(None),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> StatusResponse:
    return await _handle_delete_diagnosis(id, request, image_url, explainability_url, current_user, db)


@router.post(
    "/{id}/delete",
    response_model=StatusResponse,
    summary="Delete diagnosis via POST (mobile proxy-safe)",
    description="Delete a diagnosis record, its Cloudinary assets, and Firestore entry."
)
async def delete_diagnosis_post(
    id: str,
    request: Request,
    payload: Optional[DeleteDiagnosisRequest] = Body(default=None),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db)
) -> StatusResponse:
    return await _handle_delete_diagnosis(
        id,
        request,
        payload.image_url if payload else None,
        payload.explainability_url if payload else None,
        current_user,
        db,
    )

import asyncio
import io
import logging
import uuid
from typing import Optional, Dict, Any
from PIL import Image
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.diagnosis import Diagnosis
from app.repositories.diagnosis_repo import DiagnosisRepository
from app.services.storage_service import get_storage_service
from app.services.recommendation_service import RecommendationService
from app.ml.disease.classifier import DiseaseClassifier
from app.ml.pest.detector import PestDetector
from app.ml.severity.analyzer import SeverityAnalyzer
from app.ml.explainability.gradcam import GradCAMGenerator
from app.ml.disease.leaf_detector import PlantLeafDetector, PlantValidationError

logger = logging.getLogger(__name__)


class DiagnosisService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repo = DiagnosisRepository(db)
        self.storage = get_storage_service()
        self.classifier = DiseaseClassifier()
        self.pest_detector = PestDetector()
        self.severity_analyzer = SeverityAnalyzer()
        self.gradcam_generator = GradCAMGenerator()
        self.leaf_detector = PlantLeafDetector.get_instance()

    def check_is_plant(self, image_bytes: bytes) -> Dict[str, Any]:
        """Verify if image is a real plant or crop leaf."""
        return self.leaf_detector.validate(image_bytes)

    async def run_full_diagnosis(
        self,
        image_bytes: bytes,
        filename: str,
        user_id: Optional[uuid.UUID] = None,
        firebase_uid: Optional[str] = None,
        crop_type: Optional[str] = "Unknown",
        language: str = "en",
        cloud_image_url: Optional[str] = None
    ) -> Diagnosis:
        """Run complete diagnostic pipeline and persist results."""
        # 1. Validate & open image
        try:
            image = Image.open(io.BytesIO(image_bytes))
            image.verify()
            image = Image.open(io.BytesIO(image_bytes))  # Re-open after verify
            # Memory optimization for production cloud containers (Voroa Nano / 512MB RAM):
            # Downscale large mobile camera photos (e.g. 12MP/50MP) to max 1024x1024 to prevent cgroup OOM kills
            if max(image.size) > 1024:
                image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
                buf = io.BytesIO()
                image.convert("RGB").save(buf, format="JPEG", quality=85)
                image_bytes = buf.getvalue()
                logger.info(f"Downscaled high-res leaf image to {image.size} for lightweight memory efficiency.")
        except Exception as e:
            logger.error(f"Invalid image format: {e}")
            raise ValueError("Invalid image file. Please upload a valid JPG or PNG.")

        from app.services.sarox_vision_service import SaroxVisionService
        from app.services.nvidia_vision_service import NvidiaVisionService, normalize_crop_name

        # 1.5. Plant & Leaf Out-of-Domain Verification (offload CPU CV off event loop)
        validation = await asyncio.to_thread(self.check_is_plant, image_bytes)
        if not validation["is_plant"]:
            logger.warning(
                f"Image rejected - NOT a plant leaf: object={validation['detected_object']}, "
                f"foliage={validation['foliage_ratio']:.2f}, skin={validation['skin_ratio']:.2f}"
            )
            raise PlantValidationError(
                message=validation["message"],
                detected_object=validation["detected_object"],
                reasons=validation["reasons"],
            )

        # 2. Run 133-class pretrained Sarox ONNX classifier + CPU analyses off the asyncio loop
        def _run_local_cv_and_onnx() -> tuple:
            d_res = self.classifier.predict(image, crop_hint=crop_type or "Unknown")
            s_res = self.severity_analyzer.analyze(image)
            p_res = self.pest_detector.detect(image)
            e_res = self.gradcam_generator.generate(image)
            try:
                sx_res = SaroxVisionService.predict(image_bytes, crop_hint=crop_type or "Unknown")
            except Exception as sx_err:
                logger.warning(f"Sarox ONNX inference skipped: {sx_err}")
                sx_res = None
            return d_res, s_res, p_res, e_res, sx_res

        disease_res, severity_res, pest_res, explain_res, sarox_res = await asyncio.to_thread(
            _run_local_cv_and_onnx
        )
        predicted_disease = disease_res["predicted_disease"]
        detected_crop = disease_res["crop_type"] if crop_type == "Unknown" else crop_type
        has_usable_sarox = bool(
            sarox_res
            and sarox_res.get("status") in {"success", "uncertain"}
            and float(sarox_res.get("confidence", 0.0)) >= 0.35
        )
        if has_usable_sarox and sarox_res:
            predicted_disease = sarox_res["predicted_disease"]
            detected_crop = sarox_res["crop_type"]
            disease_res["predicted_disease"] = predicted_disease
            disease_res["crop_type"] = detected_crop
            disease_res["confidence"] = float(sarox_res["confidence"])
            disease_res["model_version"] = sarox_res["model_version"][:50]
            disease_res["inference_time_ms"] = sarox_res["inference_time_ms"]
            disease_res["ensemble_results"]["models"] = [
                {
                    "model_name": "Sarox RepViT-M0.9 ONNX (133-Class)",
                    "prediction": p["predicted_disease"],
                    "confidence": float(p["confidence"]),
                    "weight": round(0.70 if idx == 0 else (0.20 if idx == 1 else 0.10), 2),
                }
                for idx, p in enumerate(sarox_res.get("top_predictions", [])[:3])
            ]
            disease_res["ensemble_results"]["consensus_agreement"] = float(sarox_res["confidence"])
            if sarox_res["is_healthy"]:
                severity_res["severity_level"] = "Healthy"
                severity_res["severity_percentage"] = 0.0

        async def _upload_original() -> str:
            if cloud_image_url and cloud_image_url.startswith("http"):
                logger.info(f"Using pre-uploaded Cloudinary image URL: {cloud_image_url}")
                return cloud_image_url
            return await self.storage.upload_file(
                file_bytes=image_bytes,
                filename=filename,
                content_type="image/jpeg",
                folder="crop-scans",
            )

        async def _run_nvidia_vision() -> Optional[Dict[str, Any]]:
            try:
                return await NvidiaVisionService.analyze_leaf(
                    image_bytes=image_bytes,
                    crop_hint=detected_crop if has_usable_sarox else (crop_type or "Unknown"),
                    cloud_image_url=cloud_image_url,
                    language=language,
                    sarox_hint=sarox_res,
                )
            except Exception as ne:
                logger.warning(f"NVIDIA Vision enhancement skipped: {ne}")
                return None

        # 3. Run Cloudinary uploads + NVIDIA NIM multimodal inference concurrently
        uploaded_image_url, gradcam_url, nvidia_res = await asyncio.gather(
            _upload_original(),
            self.storage.upload_file(
                file_bytes=explain_res["heatmap_bytes"],
                filename=f"gradcam_{uuid.uuid4().hex}.jpg",
                content_type="image/jpeg",
                folder="explainability",
            ),
            _run_nvidia_vision(),
        )

        if nvidia_res and nvidia_res.get("predicted_disease"):
            logger.info(f"Applying NVIDIA NIM Vision diagnosis: {nvidia_res['predicted_disease']}")
            nvidia_crop = normalize_crop_name(
                str(nvidia_res.get("crop_type") or ""),
                fallback_crop=detected_crop,
            )
            nvidia_disease = nvidia_res["predicted_disease"]
            nvidia_conf = float(nvidia_res.get("confidence", 0.90))

            # Prefer calibrated 133-class Sarox ONNX prediction when confident on leaf/fruit classes,
            # while letting Nemotron 3.5 120B VL take the lead on unknown/uncertain/tuber samples.
            sarox_decisive = bool(
                has_usable_sarox
                and sarox_res
                and sarox_res.get("status") == "success"
                and float(sarox_res.get("confidence", 0.0)) >= 0.72
                and (
                    sarox_res["crop_type"].lower() == nvidia_crop.lower()
                    or (sarox_res["crop_type"].lower() != "tomato" and nvidia_crop.lower() == "tomato")
                )
            )
            if sarox_decisive and sarox_res:
                predicted_disease = sarox_res["predicted_disease"]
                detected_crop = sarox_res["crop_type"]
                conf_val = max(float(sarox_res["confidence"]), nvidia_conf if predicted_disease.lower() == nvidia_disease.lower() else float(sarox_res["confidence"]))
            else:
                predicted_disease = nvidia_disease
                detected_crop = nvidia_crop
                conf_val = nvidia_conf

            disease_res["confidence"] = conf_val
            vision_model_id = nvidia_res.get("vision_model") or settings.NVIDIA_MODEL
            is_120b = "120b" in vision_model_id.lower()
            vlm_label = "NVIDIA Nemotron-3.5 VL 120B" if is_120b else "NVIDIA Nemotron-3 Omni Vision"
            disease_res["model_version"] = (
                ("Sarox+Nemotron3.5-120B" if is_120b else "Sarox+Nemotron3")[:50]
                if has_usable_sarox
                else vision_model_id[:50]
            )

            secondary_model = (
                {
                    "model_name": "Sarox RepViT-M0.9 ONNX (133-Class)",
                    "prediction": sarox_res["predicted_disease"],
                    "confidence": float(sarox_res["confidence"]),
                    "weight": 0.50 if sarox_decisive else 0.35,
                }
                if has_usable_sarox and sarox_res
                else {
                    "model_name": "Botanical Foliar CV",
                    "prediction": disease_res["predicted_disease"],
                    "confidence": float(disease_res.get("ensemble_results", {}).get("consensus_agreement", conf_val)),
                    "weight": 0.25,
                }
            )
            disease_res["ensemble_results"]["models"] = [
                {
                    "model_name": vlm_label,
                    "prediction": nvidia_disease,
                    "confidence": nvidia_conf,
                    "weight": 0.50 if sarox_decisive else (0.65 if has_usable_sarox else 0.75),
                },
                secondary_model,
            ]
            disease_res["ensemble_results"]["consensus_agreement"] = conf_val
            disease_res["ensemble_results"]["nvidia_nemotron_vision"] = {
                "disease": predicted_disease,
                "crop_type": detected_crop,
                "is_healthy": bool(nvidia_res.get("is_healthy", False)),
                "confidence": conf_val,
                "pathogen": nvidia_res.get("pathogen", ""),
                "reasoning": nvidia_res.get("ai_reasoning", ""),
                "focus": nvidia_res.get("focus_description") or nvidia_res.get("visual_observations", ""),
                "attention_regions": nvidia_res.get("attention_regions", []),
            }

        # 4. Harmonize Severity Analysis with NVIDIA Vision assessment
        if nvidia_res and nvidia_res.get("is_healthy"):
            severity_res["severity_level"] = "Healthy"
            severity_res["severity_percentage"] = 0.0
        elif nvidia_res and "diseased_area_percent" in nvidia_res:
            severity_res["severity_percentage"] = float(nvidia_res["diseased_area_percent"])
            if nvidia_res.get("severity_level"):
                severity_res["severity_level"] = str(nvidia_res["severity_level"]).capitalize()
        elif nvidia_res and nvidia_res.get("severity_level") in ["Mild", "Moderate", "Severe"]:
            if severity_res["severity_level"] == "Healthy":
                severity_res["severity_level"] = nvidia_res["severity_level"]
                severity_res["severity_percentage"] = (
                    25.0
                    if nvidia_res["severity_level"] == "Moderate"
                    else (10.0 if nvidia_res["severity_level"] == "Mild" else 60.0)
                )

        # 7. Recommendations
        recommendations = RecommendationService.get_disease_recommendations(
            disease_name=predicted_disease,
            language=language
        )
        if nvidia_res:
            # Enrich recommendations with clinical details extracted directly by the vision model
            if nvidia_res.get("symptoms"):
                recommendations["symptoms"] = nvidia_res["symptoms"]
            if nvidia_res.get("organic_control"):
                recommendations["organic_control"] = nvidia_res["organic_control"]
            if nvidia_res.get("chemical_control"):
                recommendations["chemical_control"] = nvidia_res["chemical_control"]
            if nvidia_res.get("cultural_practices"):
                recommendations["cultural_practices"] = nvidia_res["cultural_practices"]
            if nvidia_res.get("safety_measures"):
                recommendations["safety"] = nvidia_res["safety_measures"]
            if nvidia_res.get("dosage"):
                recommendations["dosage"] = nvidia_res["dosage"]
            if nvidia_res.get("spray_interval_days"):
                recommendations["interval_days"] = nvidia_res["spray_interval_days"]
            if nvidia_res.get("pathogen"):
                recommendations["pathogen"] = nvidia_res["pathogen"]
            if nvidia_res.get("urgency_window"):
                recommendations["urgency_window"] = nvidia_res["urgency_window"]
            if nvidia_res.get("local_names"):
                recommendations["local_names"] = nvidia_res["local_names"]

        # 8. Persist to Database
        diagnosis = await self.repo.create(
            user_id=user_id,
            image_url=uploaded_image_url,
            crop_type=detected_crop,
            predicted_disease=predicted_disease,
            confidence=disease_res["confidence"],
            severity=severity_res["severity_level"],
            severity_percentage=severity_res["severity_percentage"],
            ensemble_results=disease_res["ensemble_results"],
            pest_detections=pest_res["detections"],
            explainability_url=gradcam_url,
            recommendations=recommendations,
            model_version=disease_res["model_version"],
            inference_time_ms=disease_res["inference_time_ms"],
            language=language,
            status="completed",
        )

        # 9. Sync full model analysis and Cloudinary image link to Firebase Firestore off the event loop
        try:
            from app.services.firestore_service import FirestoreService

            owner_id = str(firebase_uid or diagnosis.user_id or "farmer_01")
            firestore_payload = {
                "id": str(diagnosis.id),
                "user_id": owner_id,
                "image_url": uploaded_image_url,
                "crop_type": detected_crop,
                "predicted_disease": predicted_disease,
                "confidence": disease_res["confidence"],
                "severity": severity_res["severity_level"],
                "severity_percentage": severity_res["severity_percentage"],
                "pest_detections": pest_res["detections"],
                "recommendations": recommendations,
                "explainability_url": gradcam_url,
                "model_version": disease_res["model_version"],
            }
            await asyncio.wait_for(
                asyncio.to_thread(FirestoreService.save_diagnosis, firestore_payload),
                timeout=2.5,
            )
            logger.info(f"Diagnosis {diagnosis.id} synced to Firebase Firestore successfully.")
        except Exception as fe:
            logger.warning(f"Firestore sync skipped/timed out cleanly: {fe}")

        return diagnosis

    async def delete_diagnosis_full(
        self,
        diag_id: str,
        requester_sql_user_id: Optional[uuid.UUID] = None,
        requester_firebase_uid: Optional[str] = None,
        extra_image_url: Optional[str] = None,
        extra_heatmap_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Delete a diagnosis record from Cloudinary, Firestore, and the SQL database."""
        from app.services.firestore_service import FirestoreService

        sql_diag = None
        parsed_uuid: Optional[uuid.UUID] = None
        try:
            parsed_uuid = uuid.UUID(str(diag_id))
        except ValueError:
            parsed_uuid = None

        if parsed_uuid:
            sql_diag = await self.repo.get(parsed_uuid)

        fs_doc = await asyncio.to_thread(FirestoreService.get_diagnosis, str(diag_id))

        # Ownership enforcement when a protected record belongs to a specific user
        if sql_diag and sql_diag.user_id is not None:
            owns_sql = requester_sql_user_id is not None and str(sql_diag.user_id) == str(requester_sql_user_id)
            owns_fs = bool(
                fs_doc
                and requester_firebase_uid
                and str(fs_doc.get("userId") or "") == str(requester_firebase_uid)
            )
            if not (owns_sql or owns_fs):
                raise PermissionError("You are not authorized to delete this diagnosis.")
        elif fs_doc and fs_doc.get("userId") not in (None, "", "farmer_01"):
            allowed_ids = {
                str(x) for x in (requester_firebase_uid, requester_sql_user_id) if x
            }
            if str(fs_doc.get("userId")) not in allowed_ids:
                raise PermissionError("You are not authorized to delete this diagnosis.")

        # Gather all Cloudinary / local asset URLs to remove
        candidate_urls = []
        for url in (
            sql_diag.image_url if sql_diag else None,
            sql_diag.explainability_url if sql_diag else None,
            fs_doc.get("imageUrl") if fs_doc else None,
            fs_doc.get("explainabilityUrl") if fs_doc else None,
            extra_image_url,
            extra_heatmap_url,
        ):
            if url and isinstance(url, str) and url not in candidate_urls:
                candidate_urls.append(url)

        storage_results = []
        if candidate_urls:
            storage_results = list(
                await asyncio.gather(
                    *(self.storage.delete_file(u) for u in candidate_urls),
                    return_exceptions=False,
                )
            )

        firestore_deleted = await asyncio.to_thread(FirestoreService.delete_diagnosis, str(diag_id))
        database_deleted = False
        if sql_diag and parsed_uuid:
            database_deleted = await self.repo.delete(parsed_uuid)

        return {
            "deleted_id": str(diag_id),
            "cloudinary_deleted_count": sum(1 for r in storage_results if r),
            "firestore_deleted": bool(firestore_deleted),
            "database_deleted": bool(database_deleted),
        }

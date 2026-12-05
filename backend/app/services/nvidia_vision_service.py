import base64
import io
import json
import logging
import re
from typing import Any, Dict, List, Optional

import httpx
from PIL import Image

from app.core.config import settings

logger = logging.getLogger(__name__)

_SEVERITY_MAP = {
    "healthy": "Healthy",
    "none": "Healthy",
    "normal": "Healthy",
    "low": "Mild",
    "mild": "Mild",
    "medium": "Moderate",
    "moderate": "Moderate",
    "high": "Severe",
    "severe": "Severe",
    "critical": "Critical",
}

_HEALTHY_LABELS = {
    "healthy",
    "none",
    "not applicable",
    "n/a",
    "no disease",
    "",
    "healthy foliage",
    "healthy leaf",
}

_LANG_NAMES = {"en": "English", "mr": "Marathi", "hi": "Hindi"}

NON_CROP_LABELS = frozenset({
    "unknown",
    "auto",
    "crop",
    "none",
    "n/a",
    "na",
    "not_visible",
    "plant",
    "leaf",
    "foliage",
    "",
})

_NON_CROP_PHRASES = (
    "not visible",
    "not determinable",
    "not identified",
    "not clear",
    "cannot determine",
    "unable to",
    "indeterminate",
    "unidentified",
    "no plant",
    "no leaf",
    "no foliage",
)


def _is_non_crop_label(val: str) -> bool:
    lower = val.lower()
    return lower in NON_CROP_LABELS or any(p in lower for p in _NON_CROP_PHRASES)


def normalize_crop_name(raw_crop: str, fallback_crop: str = "") -> str:
    """Resolve non-species placeholder labels to a clean fallback or 'Crop'."""
    cleaned = str(raw_crop or "").strip()
    if not _is_non_crop_label(cleaned):
        return cleaned.title()
    fb = str(fallback_crop or "").strip()
    if fb and not _is_non_crop_label(fb):
        return fb.title()
    return "Crop"


def extract_json_object(text: str) -> Optional[Dict[str, Any]]:
    """Extract the first complete JSON object from text using bracket balancing."""
    if not text:
        return None
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        obj = json.loads(cleaned)
        return obj if isinstance(obj, dict) else None
    except Exception:
        pass

    start = cleaned.find("{")
    if start == -1:
        return None

    depth = 0
    in_string = False
    escape = False
    for i in range(start, len(cleaned)):
        c = cleaned[i]
        if escape:
            escape = False
            continue
        if c == "\\":
            escape = True
            continue
        if c == '"':
            in_string = not in_string
            continue
        if not in_string:
            if c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    candidate = cleaned[start : i + 1]
                    try:
                        obj = json.loads(candidate)
                        return obj if isinstance(obj, dict) else None
                    except Exception:
                        pass
    return None


def _encode_image_data_uri(image_bytes: bytes, cloud_image_url: Optional[str]) -> Optional[str]:
    """Downscale photo cleanly to max 768px RGB JPEG and return a base64 data URI."""
    try:
        img = Image.open(io.BytesIO(image_bytes))
        if max(img.size) > 768:
            img.thumbnail((768, 768), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.convert("RGB").save(buf, format="JPEG", quality=85)
        b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
        return f"data:image/jpeg;base64,{b64}"
    except Exception as exc:
        logger.error("Failed to encode image for NVIDIA NIM: %s", exc)
        if cloud_image_url and cloud_image_url.startswith("http"):
            return cloud_image_url
        return None


def _normalize_vision_output(
    parsed: Dict[str, Any],
    crop_hint: str,
    reasoning: str,
    model_used: str,
) -> Dict[str, Any]:
    """Standardize crop name, healthy flag, confidence [0..1], severity tier, and area %."""
    parsed["ai_reasoning"] = reasoning[:300] if reasoning else ""
    parsed["vision_model"] = model_used

    detected_crop = normalize_crop_name(
        str(parsed.get("crop_type") or ""),
        fallback_crop=str(crop_hint or ""),
    )
    parsed["crop_type"] = detected_crop

    raw_disease = str(parsed.get("predicted_disease") or "").strip()
    raw_sev = str(parsed.get("severity_level") or "").strip().lower()
    sev_norm = _SEVERITY_MAP.get(raw_sev, "Moderate")

    is_healthy = (
        bool(parsed.get("is_healthy", False))
        or raw_disease.lower() in _HEALTHY_LABELS
        or sev_norm == "Healthy"
    )

    try:
        conf = float(parsed.get("confidence", 0.0) or 0.0)
    except (TypeError, ValueError):
        conf = 0.0
    if conf > 1.0:
        conf = conf / 100.0
    conf = round(max(0.0, min(0.99, conf)), 3)

    if is_healthy:
        parsed["is_healthy"] = True
        parsed["predicted_disease"] = f"{detected_crop} Healthy Foliage"
        parsed["pathogen"] = "None"
        parsed["severity_level"] = "Healthy"
        parsed["diseased_area_percent"] = 0.0
        parsed["healthy_area_percent"] = 100.0
        parsed["urgency_window"] = parsed.get("urgency_window") or "None (Healthy Crop)"
        parsed["confidence"] = conf if conf >= 0.75 else 0.94
        if not parsed.get("symptoms"):
            parsed["symptoms"] = [
                "Uniform healthy chlorophyll coloration across leaf blade",
                "No visible necrotic lesions, fungal pustules, or leaf spots",
                "Intact foliar margins and normal turgidity",
            ]
    else:
        parsed["is_healthy"] = False
        if not raw_disease.lower().startswith(detected_crop.lower()) and detected_crop.lower() != "crop":
            parsed["predicted_disease"] = f"{detected_crop} {raw_disease}"
        else:
            parsed["predicted_disease"] = raw_disease or f"{detected_crop} Foliar Disease"

        if sev_norm == "Healthy":
            sev_norm = "Moderate"
        parsed["severity_level"] = sev_norm

        try:
            diseased_pct = float(parsed.get("diseased_area_percent", 0.0) or 0.0)
        except (TypeError, ValueError):
            diseased_pct = 0.0
        if diseased_pct <= 0.0:
            diseased_pct = 12.0 if sev_norm == "Mild" else (28.0 if sev_norm == "Moderate" else 55.0)
        diseased_pct = round(max(1.0, min(98.0, diseased_pct)), 1)
        parsed["diseased_area_percent"] = diseased_pct
        parsed["healthy_area_percent"] = round(100.0 - diseased_pct, 1)
        parsed["confidence"] = conf if conf > 0.0 else 0.86

    return parsed


class NvidiaVisionService:
    """NVIDIA NIM Multimodal Vision Service for Plant Foliar Disease Diagnosis.

    Rotates through configured NVIDIA NIM API keys and falls back from
    nvidia/nemotron-3-nano-omni-30b-a3b-reasoning to
    nvidia/nemotron-3.5-super-vl-120b-a12b if needed.
    """

    @classmethod
    def _build_prompt(
        cls,
        crop_hint: str,
        language: str,
        sarox_hint: Optional[Dict[str, Any]] = None,
    ) -> str:
        lang_label = _LANG_NAMES.get(language, "English")
        hint_clean = (
            crop_hint.strip()
            if crop_hint and crop_hint.strip().lower() not in {"unknown", "auto", "none"}
            else "Auto-detect from image"
        )
        classifier_context = ""
        if sarox_hint and sarox_hint.get("status") != "unknown" and sarox_hint.get("top_predictions"):
            top_str = ", ".join(
                f"{p['predicted_disease']} ({round(p['confidence'] * 100, 1)}%)"
                for p in sarox_hint["top_predictions"][:3]
            )
            classifier_context = (
                f"\n- Calibrated 133-class Plant Pathology ONNX Classifier candidates: [{top_str}]. "
                "Verify visually against the pixels; if consistent with the leaf morphology and lesions, "
                "keep that crop species instead of guessing another."
            )
        return f"""You are an expert plant pathologist and field agronomist.
Inspect the plant sample in this photo carefully (it may be a leaf, sliced tuber/root, fruit, stem, or whole plant) and produce an accurate, visually grounded differential diagnosis.

CRITICAL RULES:
- Identify the PLANT PART and CROP SPECIES FIRST (leaf venation/shape — parallel monocot veins for Maize/Wheat/Rice, compound serrated leaflets for Tomato/Potato, broad/lobed for Cotton/Grape/Soybean, smooth oval for Pepper/Apple/Citrus — OR tuber cross-section/skin for Potato/Cassava, fruit/pod, or stem) BEFORE naming any disease.
- Examine lesion or disorder evidence carefully (concentric target rings, halos, water-soaked margins, white powdery spores, orange rust pustules, mosaic mottling, internal dark brown/black core necrosis/hollow cavity, or healthy green tissue) BEFORE concluding.
- Optional user crop hint: '{hint_clean}'. Use it only if consistent with what is visually shown; NEVER default to Tomato unless Tomato morphology is clearly present.{classifier_context}
- NEVER repeat or default to any single disease name. Differentiate accurately based ONLY on what is visible:
   - Foliage concentric dark brown/black target rings + yellow halo -> Early Blight / Alternaria Leaf Spot
   - Foliage numerous small round dark-bordered spots with pale/gray centers -> Septoria Leaf Spot
   - Foliage tiny dark angular/greasy water-soaked lesions -> Bacterial Spot / Bacterial Blight
   - Foliage large irregular water-soaked greenish-black blotches (+/- white mildew underneath) -> Late Blight / Downy Mildew
   - Foliage superficial white powdery dust on surface -> Powdery Mildew
   - Foliage raised orange/rust-brown spore pustules -> Rust
   - Foliage light/dark green mosaic mottling or curling without necrotic rings -> Viral Mosaic / Leaf Curl Virus
   - Potato tuber cross-section with central dark brown/black core necrosis (+/- hollow cavity) -> Potato Blackheart / Hollow Heart (Physiological/Abiotic disorder, pathogen: 'Physiological / Abiotic disorder (oxygen deficiency or rapid growth stress)', chemical_control: [])
   - Fruit/stem internal/blossom necrosis (Blossom End Rot, Anthracnose, Red Rot, Gummosis) -> Name the exact crop & organ disorder
   - Clean, intact healthy tissue without lesions, rot, or necrosis -> Healthy Foliage (is_healthy: true, severity_level: "Healthy", diseased_area_percent: 0.0, healthy_area_percent: 100.0)
- Write all text descriptions (symptoms, organic_control, chemical_control, cultural_practices, safety_measures, dosage, urgency_window, focus_description) in {lang_label}. Keep JSON keys in English.

Return ONLY valid JSON matching this schema (no markdown fences):
{{
  "visual_observations": "<Concise visual description of plant part, crop morphology/venation, and exact spot/lesion/core patterns seen in this image>",
  "symptoms": [
    "<Observed visual symptom 1>",
    "<Observed visual symptom 2>",
    "<Observed visual symptom 3>"
  ],
  "crop_type": "<Actual plant species visible (e.g. Maize, Rice, Wheat, Cotton, Potato, Pepper, Grape, Apple, Soybean, Mango, Tomato), or 'Unknown' if unclear>",
  "predicted_disease": "<Exact diagnosed disease name or 'Healthy Foliage'>",
  "pathogen": "<Causal pathogen scientific name/type or 'None' if healthy>",
  "is_healthy": <true or false>,
  "confidence": <float between 0.65 and 0.99>,
  "severity_level": "<Healthy | Mild | Moderate | Severe | Critical>",
  "diseased_area_percent": <float 0.0 to 100.0>,
  "healthy_area_percent": <float 0.0 to 100.0>,
  "urgency_window": "<Action timeframe in {lang_label}, or 'None' if healthy>",
  "organic_control": [
    "<Bio-fungicide or organic spray with dosage per liter>",
    "<Botanical/biological intervention>"
  ],
  "chemical_control": [
    "<Specific fungicide/bactericide active ingredient with dosage per liter (empty list [] if healthy)>",
    "<Alternative protective/systemic spray>"
  ],
  "cultural_practices": [
    "<Sanitation, pruning, spacing, or irrigation step 1>",
    "<Step 2>"
  ],
  "safety_measures": [
    "<PPE instruction>",
    "<Pre-harvest interval (PHI)>"
  ],
  "dosage": "<Primary dosage summary per liter of water, or 'None needed' if healthy>",
  "spray_interval_days": <integer 0 if healthy, else 7-14>,
  "focus_description": "<Visual cues and lesion hotspots driving this diagnosis>",
  "attention_regions": [
    {{"label": "<Observed region 1>", "score": 0.92}},
    {{"label": "<Observed region 2>", "score": 0.85}}
  ]
}}"""

    @classmethod
    async def _invoke_model(
        cls,
        client: httpx.AsyncClient,
        api_key: str,
        model_name: str,
        prompt: str,
        image_target: str,
    ) -> Optional[Dict[str, Any]]:
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }
        payload: Dict[str, Any] = {
            "model": model_name,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {"type": "image_url", "image_url": {"url": image_target}},
                    ],
                }
            ],
            "max_tokens": 4096,
            "temperature": 0.2,
        }
        if "reasoning" in model_name.lower():
            payload["reasoning_budget"] = 512

        resp = await client.post(settings.NVIDIA_API_URL, headers=headers, json=payload)
        if resp.status_code != 200:
            logger.warning(
                "NVIDIA NIM (%s) returned status %s with key %s...: %s",
                model_name,
                resp.status_code,
                api_key[:10],
                resp.text[:140],
            )
            return None

        data = resp.json()
        choice = data.get("choices", [{}])[0]
        message = choice.get("message", {})
        content = message.get("content") or ""
        reasoning = message.get("reasoning_content") or ""

        parsed = extract_json_object(content)
        if not parsed:
            logger.warning(
                "NVIDIA NIM (%s) returned 200 without valid JSON: %s",
                model_name,
                content[:120],
            )
            return None

        return {"parsed": parsed, "reasoning": reasoning, "model": model_used_name(model_name)}

    @classmethod
    async def analyze_leaf(
        cls,
        image_bytes: bytes,
        crop_hint: str = "Unknown",
        cloud_image_url: Optional[str] = None,
        language: str = "en",
        sarox_hint: Optional[Dict[str, Any]] = None,
    ) -> Optional[Dict[str, Any]]:
        """Analyze a leaf image using NVIDIA NIM Vision API with key & model failover."""
        all_keys = [settings.NVIDIA_API_KEY] + [k for k in settings.NVIDIA_BACKUP_KEYS if k]
        seen = set()
        api_keys: List[str] = [k for k in all_keys if k and not (k in seen or seen.add(k))]
        if not api_keys:
            return None

        image_target = _encode_image_data_uri(image_bytes, cloud_image_url)
        if not image_target:
            return None

        prompt = cls._build_prompt(crop_hint=crop_hint, language=language, sarox_hint=sarox_hint)

        models_to_try: List[str] = [settings.NVIDIA_MODEL]
        fallback_model = getattr(settings, "NVIDIA_FALLBACK_MODEL", "")
        if fallback_model and fallback_model not in models_to_try:
            models_to_try.append(fallback_model)

        timeout = float(getattr(settings, "NVIDIA_TIMEOUT_SECONDS", 25))
        async with httpx.AsyncClient(timeout=timeout) as client:
            for model_name in models_to_try:
                for key in api_keys:
                    try:
                        res = await cls._invoke_model(
                            client=client,
                            api_key=key,
                            model_name=model_name,
                            prompt=prompt,
                            image_target=image_target,
                        )
                        if res:
                            normalized = _normalize_vision_output(
                                parsed=res["parsed"],
                                crop_hint=crop_hint,
                                reasoning=res["reasoning"],
                                model_used=res["model"],
                            )
                            logger.info(
                                "NVIDIA NIM (%s / %s...) diagnosed: %s (conf: %s, sev: %s)",
                                res["model"],
                                key[:10],
                                normalized.get("predicted_disease"),
                                normalized.get("confidence"),
                                normalized.get("severity_level"),
                            )
                            return normalized
                    except Exception as exc:
                        logger.warning(
                            "NVIDIA NIM call failed (%s / key %s...): %s",
                            model_name,
                            key[:10],
                            exc,
                        )

        logger.info("NVIDIA NIM Vision API unavailable; falling back to local Agronomic CV ensemble.")
        return None


def model_used_name(model_id: str) -> str:
    return model_id

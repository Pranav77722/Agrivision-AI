import io
import json
import logging
import os
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

import numpy as np
from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

_MODEL_BASE_URL = "https://huggingface.co/sarang-sketch/sarox-agriDetect/resolve/main"
_DEFAULT_WEIGHTS_DIR = Path(__file__).resolve().parents[1] / "ml" / "weights" / "sarox_agridetect"

_CROP_ALIASES: Dict[str, str] = {
    "corn": "maize",
    "pepper": "pepper_bell",
    "bell pepper": "pepper_bell",
    "bell_pepper": "pepper_bell",
    "chili": "chilli",
    "eggplant": "brinjal",
    "aubergine": "brinjal",
    "peanut": "groundnut",
    "paddy": "rice",
}


@dataclass
class _SaroxRuntime:
    session: Any
    input_name: str
    classes: List[Dict[str, Any]]
    resize_size: int
    crop_size: int
    mean: np.ndarray
    std: np.ndarray
    temperature: float
    abstain_threshold: float
    energy_threshold: float
    version: str
    crops: List[str]


_LOCK = threading.Lock()
_RUNTIME: Optional[_SaroxRuntime] = None
_LOAD_FAILED = False


def _ensure_model_files(weights_dir: Path) -> bool:
    """Download model.onnx and config.json once if missing from disk."""
    cfg_path = weights_dir / "config.json"
    onnx_path = weights_dir / "model.onnx"
    if cfg_path.is_file() and onnx_path.is_file():
        return True

    try:
        import httpx

        weights_dir.mkdir(parents=True, exist_ok=True)
        for filename in ("config.json", "model.onnx"):
            target = weights_dir / filename
            if target.is_file():
                continue
            url = f"{_MODEL_BASE_URL}/{filename}"
            logger.info("Downloading Sarox ONNX asset from %s...", url)
            with httpx.Client(timeout=120.0, follow_redirects=True) as client:
                with client.stream("GET", url) as resp:
                    resp.raise_for_status()
                    tmp = target.with_suffix(target.suffix + ".tmp")
                    with open(tmp, "wb") as f:
                        for chunk in resp.iter_bytes(chunk_size=65536):
                            f.write(chunk)
                    tmp.replace(target)
        return cfg_path.is_file() and onnx_path.is_file()
    except Exception as exc:
        logger.warning("Could not download Sarox ONNX assets: %s", exc)
        return False


def _get_runtime() -> Optional[_SaroxRuntime]:
    """Thread-safe lazy loader for the 133-class Sarox RepViT ONNX runtime."""
    global _RUNTIME, _LOAD_FAILED
    if _RUNTIME is not None:
        return _RUNTIME
    if _LOAD_FAILED:
        return None

    with _LOCK:
        if _RUNTIME is not None:
            return _RUNTIME
        if _LOAD_FAILED:
            return None

        try:
            if os.getenv("DISABLE_SAROX_ONNX", "").lower() in ("1", "true", "yes"):
                logger.info("Sarox ONNX disabled via DISABLE_SAROX_ONNX env flag.")
                _LOAD_FAILED = True
                return None

            os.environ.setdefault("OMP_NUM_THREADS", "1")
            os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
            import onnxruntime as ort

            if not _ensure_model_files(_DEFAULT_WEIGHTS_DIR):
                _LOAD_FAILED = True
                return None

            cfg = json.loads((_DEFAULT_WEIGHTS_DIR / "config.json").read_text(encoding="utf-8"))
            opts = ort.SessionOptions()
            # Keep memory & threads bounded inside 512 MB Voroa containers
            opts.intra_op_num_threads = 1
            opts.inter_op_num_threads = 1
            opts.enable_cpu_mem_arena = False
            opts.enable_mem_pattern = False
            opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
            onnx_rel = cfg.get("onnx", {}).get("file", "model.onnx")
            session = ort.InferenceSession(
                str(_DEFAULT_WEIGHTS_DIR / onnx_rel),
                sess_options=opts,
                providers=["CPUExecutionProvider"],
            )
            pre = cfg["preprocessing"]
            cal = cfg["calibration"]
            classes = cfg["classes"]
            _RUNTIME = _SaroxRuntime(
                session=session,
                input_name=session.get_inputs()[0].name,
                classes=classes,
                resize_size=int(pre["resize_size"]),
                crop_size=int(pre["crop_size"]),
                mean=np.asarray(pre["mean"], dtype=np.float32),
                std=np.asarray(pre["std"], dtype=np.float32),
                temperature=float(cal["temperature"]),
                abstain_threshold=float(cal["abstain_threshold"]),
                energy_threshold=float(cal["energy_threshold"]),
                version=str(cfg.get("model_version", "2.0.0")),
                crops=sorted({c["crop"] for c in classes}),
            )
            logger.info("Sarox RepViT ONNX model loaded (%d classes).", len(classes))
            return _RUNTIME
        except Exception as exc:
            logger.warning("Sarox ONNX initialization unavailable: %s", exc)
            _LOAD_FAILED = True
            return None


def _to_rgb(image_bytes: bytes) -> Image.Image:
    with Image.open(io.BytesIO(image_bytes)) as img:
        try:
            img = ImageOps.exif_transpose(img)
        except Exception:
            pass
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            rgba = img.convert("RGBA")
            bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
            return Image.alpha_composite(bg, rgba).convert("RGB")
        return img.convert("RGB")


def _preprocess(img: Image.Image, rt: _SaroxRuntime) -> np.ndarray:
    w, h = img.size
    rs = rt.resize_size
    nw, nh = (rs, int(rs * h / w)) if w <= h else (int(rs * w / h), rs)
    if (nw, nh) != (w, h):
        img = img.resize((nw, nh), resample=Image.Resampling.BILINEAR)
    cs = rt.crop_size
    top = int(round((nh - cs) / 2.0))
    left = int(round((nw - cs) / 2.0))
    arr = np.asarray(img.crop((left, top, left + cs, top + cs)), dtype=np.float32) / np.float32(255.0)
    arr = (arr - rt.mean) / rt.std
    return np.ascontiguousarray(arr.transpose(2, 0, 1)[np.newaxis], dtype=np.float32)


def _format_class_prediction(cls_info: Dict[str, Any], conf: float) -> Dict[str, Any]:
    crop_display = str(cls_info.get("crop_display") or cls_info.get("crop", "Crop")).title()
    cond_display = str(cls_info.get("condition_display") or cls_info.get("condition", "")).strip()
    is_healthy = bool(cls_info.get("is_healthy", False))
    if is_healthy:
        disease_name = f"{crop_display} Healthy Foliage"
    else:
        cond_title = cond_display.title() if cond_display else "Foliar Disease"
        disease_name = (
            cond_title
            if cond_title.lower().startswith(crop_display.lower())
            else f"{crop_display} {cond_title}"
        )
    return {
        "class_id": cls_info["id"],
        "crop_key": cls_info["crop"],
        "crop_type": crop_display,
        "organ": cls_info.get("organ", "leaf"),
        "condition": cond_display,
        "predicted_disease": disease_name,
        "is_healthy": is_healthy,
        "confidence": round(float(conf), 4),
    }


def _match_hint_crop(crop_hint: str, available_crops: Sequence[str]) -> Optional[str]:
    norm = str(crop_hint or "").strip().lower()
    if not norm or norm in {"unknown", "auto", "none", "crop", ""}:
        return None
    mapped = _CROP_ALIASES.get(norm, norm)
    if mapped in available_crops:
        return mapped
    for c in available_crops:
        if mapped in c or c in mapped:
            return c
    return None


class SaroxVisionService:
    """Offline 133-class RepViT ONNX crop/disease classifier via Sarox Plangton 2.0."""

    @classmethod
    def predict(cls, image_bytes: bytes, crop_hint: str = "Unknown") -> Optional[Dict[str, Any]]:
        rt = _get_runtime()
        if rt is None:
            return None

        t0 = time.perf_counter()
        try:
            rgb_img = _to_rgb(image_bytes)
            batch = _preprocess(rgb_img, rt)
            logits = rt.session.run(None, {rt.input_name: batch})[0][0].astype(np.float64)
        except Exception as exc:
            logger.warning("Sarox ONNX inference error: %s", exc)
            return None

        scaled = logits / rt.temperature
        z_max = scaled.max()
        exp_z = np.exp(scaled - z_max)
        probs = exp_z / exp_z.sum()
        energy = float(-rt.temperature * (z_max + np.log(exp_z.sum())))
        order = np.argsort(-probs)
        best_idx = int(order[0])
        best_prob = float(probs[best_idx])

        hint_crop = _match_hint_crop(crop_hint, rt.crops)
        chosen_idx = best_idx
        chosen_prob = best_prob

        # If user supplied a crop hint and unconditional confidence isn't decisive, pick best class inside that crop
        if hint_crop and best_prob < 0.70 and energy <= rt.energy_threshold + 1.5:
            for idx in order:
                if rt.classes[int(idx)]["crop"] == hint_crop and float(probs[int(idx)]) >= 0.15:
                    chosen_idx = int(idx)
                    chosen_prob = float(probs[chosen_idx])
                    break

        top_candidates = [
            _format_class_prediction(rt.classes[int(i)], float(probs[int(i)]))
            for i in order[:3]
        ]

        crop_marginals: Dict[str, float] = {c: 0.0 for c in rt.crops}
        for c_info, pk in zip(rt.classes, probs):
            crop_marginals[c_info["crop"]] += float(pk)
        top_crops = {
            k: round(v, 4)
            for k, v in sorted(crop_marginals.items(), key=lambda kv: -kv[1])[:5]
        }

        is_ood = energy > rt.energy_threshold
        if is_ood:
            status = "unknown"
        elif chosen_prob >= 0.65:
            status = "success"
        else:
            status = "uncertain"

        chosen = _format_class_prediction(rt.classes[chosen_idx], chosen_prob)
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        return {
            "status": status,
            "is_out_of_distribution": is_ood,
            "energy": round(energy, 3),
            "energy_threshold": rt.energy_threshold,
            "crop_type": chosen["crop_type"],
            "predicted_disease": chosen["predicted_disease"],
            "is_healthy": chosen["is_healthy"],
            "confidence": chosen["confidence"],
            "organ": chosen["organ"],
            "class_id": chosen["class_id"],
            "top_predictions": top_candidates,
            "crop_probabilities": top_crops,
            "model_version": f"Sarox-RepViT-ONNX-v{rt.version}",
            "inference_time_ms": elapsed_ms,
        }

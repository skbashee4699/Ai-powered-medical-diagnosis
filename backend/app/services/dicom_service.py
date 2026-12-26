from __future__ import annotations

import io
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image

try:
    import pydicom
    from pydicom.pixel_data_handlers.util import apply_voi_lut

    PYDICOM_AVAILABLE = True
except ImportError:
    PYDICOM_AVAILABLE = False


ALLOWED_EXTENSIONS = {".dcm", ".dicom", ".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff"}


def is_dicom_bytes(filename: str, content: bytes) -> bool:
    ext = Path(filename).suffix.lower()
    if ext in {".dcm", ".dicom"}:
        return True
    return len(content) > 132 and content[128:132] == b"DICM"


def _normalize_to_uint8(arr: np.ndarray) -> np.ndarray:
    arr = arr.astype(np.float32)
    min_val = float(np.nanmin(arr))
    max_val = float(np.nanmax(arr))
    if max_val - min_val < 1e-6:
        return np.zeros_like(arr, dtype=np.uint8)
    scaled = (arr - min_val) / (max_val - min_val)
    return np.clip(scaled * 255.0, 0, 255).astype(np.uint8)


def _safe_str(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text if text else None


def assess_image_quality(gray: np.ndarray) -> tuple[float, str, dict[str, Any]]:
    """
    Compute diagnostic image quality QA metrics using OpenCV:
    - Laplacian variance (sharpness / motion-blur detection)
    - Mean intensity (under/over-exposure check)
    - Contrast standard deviation
    """
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean())
    contrast = float(gray.std())
    h, w = gray.shape[:2]

    # Normalize sub-scores to [0, 100]
    sharpness_score = min(100.0, (sharpness / 140.0) * 100.0)
    exposure_penalty = abs(brightness - 122.0) / 122.0 * 45.0
    exposure_score = max(10.0, 100.0 - exposure_penalty)
    contrast_score = min(100.0, (contrast / 58.0) * 100.0)
    res_score = 100.0 if min(h, w) >= 512 else 82.0 if min(h, w) >= 224 else 45.0

    overall = round(
        0.35 * sharpness_score
        + 0.25 * exposure_score
        + 0.25 * contrast_score
        + 0.15 * res_score,
        1,
    )

    warnings: list[str] = []
    if sharpness < 30.0:
        warnings.append("Low sharpness / possible motion blur")
    if brightness < 45.0:
        warnings.append("Underexposed / dark radiograph")
    elif brightness > 205.0:
        warnings.append("Overexposed / washed-out intensity")
    if contrast < 24.0:
        warnings.append("Low dynamic contrast")
    if min(h, w) < 224:
        warnings.append("Low spatial resolution (<224px)")

    label = "Good" if overall >= 72.0 else "Fair" if overall >= 50.0 else "Low Quality"

    metrics = {
        "sharpness_laplacian": round(sharpness, 1),
        "brightness_mean": round(brightness, 1),
        "contrast_std": round(contrast, 1),
        "resolution": f"{w}x{h}",
        "warnings": warnings,
    }
    return overall, label, metrics


def load_medical_image(
    filename: str,
    content: bytes,
    apply_clahe: bool = True,
    modality: str = "chest_xray",
) -> tuple[np.ndarray, np.ndarray, str, dict[str, Any] | None, dict[str, Any], float, str, dict[str, Any]]:
    """
    Parse DICOM or raster Chest X-ray / Brain MRI bytes and return image arrays,
    DICOM metadata, preprocessing info, and image quality QA metrics.
    """
    dicom_metadata: dict[str, Any] | None = None
    ext = Path(filename).suffix.lower()
    slice_count = 1
    selected_slice = 1

    if is_dicom_bytes(filename, content):
        if not PYDICOM_AVAILABLE:
            raise ValueError("DICOM support requires pydicom to be installed.")
        ds = pydicom.dcmread(io.BytesIO(content), force=True)
        if not hasattr(ds, "pixel_array"):
            raise ValueError("Uploaded DICOM file does not contain pixel data.")

        try:
            pixel_array = apply_voi_lut(ds.pixel_array, ds)
        except Exception:
            pixel_array = ds.pixel_array

        while pixel_array.ndim > 2 and pixel_array.shape[-1] not in (3, 4):
            slice_count = int(pixel_array.shape[0])
            selected_slice = slice_count // 2
            pixel_array = pixel_array[selected_slice]

        if pixel_array.ndim == 3:
            gray_raw = cv2.cvtColor(_normalize_to_uint8(pixel_array[..., :3]), cv2.COLOR_RGB2GRAY)
        else:
            arr = pixel_array.astype(np.float32)
            photometric = str(getattr(ds, "PhotometricInterpretation", "")).upper()
            gray_raw = _normalize_to_uint8(arr)
            if photometric == "MONOCHROME1":
                gray_raw = 255 - gray_raw

        file_format = "DICOM"
        dicom_metadata = {
            "patient_id": _safe_str(getattr(ds, "PatientID", None)),
            "patient_name": _safe_str(getattr(ds, "PatientName", None)),
            "patient_sex": _safe_str(getattr(ds, "PatientSex", None)),
            "patient_age": _safe_str(getattr(ds, "PatientAge", None)),
            "modality": _safe_str(getattr(ds, "Modality", "MR" if modality == "brain_mri" else "CR/DX")),
            "study_date": _safe_str(getattr(ds, "StudyDate", None)),
            "body_part": _safe_str(getattr(ds, "BodyPartExamined", "HEAD" if modality == "brain_mri" else "CHEST")),
            "view_position": _safe_str(getattr(ds, "ViewPosition", None)),
            "photometric_interpretation": _safe_str(getattr(ds, "PhotometricInterpretation", None)),
            "manufacturer": _safe_str(getattr(ds, "Manufacturer", None)),
            "rows": int(getattr(ds, "Rows", gray_raw.shape[0])),
            "columns": int(getattr(ds, "Columns", gray_raw.shape[1])),
            "slices": slice_count if slice_count > 1 else None,
            "selected_slice": (selected_slice + 1) if slice_count > 1 else None,
            "bits_stored": _safe_str(getattr(ds, "BitsStored", None)),
            "window_center": _safe_str(getattr(ds, "WindowCenter", None)),
            "window_width": _safe_str(getattr(ds, "WindowWidth", None)),
            "study_description": _safe_str(getattr(ds, "StudyDescription", None)),
            "institution": _safe_str(getattr(ds, "InstitutionName", None)),
        }
        dicom_metadata = {k: v for k, v in dicom_metadata.items() if v is not None}
    else:
        if ext not in ALLOWED_EXTENSIONS:
            raise ValueError(
                f"Unsupported file format '{ext}'. Supported formats: DICOM (.dcm), PNG, JPEG, BMP, TIFF."
            )
        try:
            pil_img = Image.open(io.BytesIO(content)).convert("L")
        except Exception as exc:
            raise ValueError(f"Could not decode image file: {exc}") from exc
        gray_raw = np.array(pil_img, dtype=np.uint8)
        file_format = ext.lstrip(".").upper()
        if file_format == "JPG":
            file_format = "JPEG"

    orig_h, orig_w = gray_raw.shape[:2]

    # Assess raw image quality BEFORE enhancement
    qa_score, qa_label, qa_metrics = assess_image_quality(gray_raw)

    # Modality-tuned preprocessing
    if modality == "brain_mri":
        # Percentile intensity clipping removes bright MRI coil spikes
        p1, p99 = np.percentile(gray_raw, [1, 99.5])
        if p99 - p1 > 1:
            clipped = np.clip((gray_raw.astype(np.float32) - p1) / (p99 - p1) * 255.0, 0, 255).astype(np.uint8)
        else:
            clipped = gray_raw
        denoised = cv2.GaussianBlur(clipped, (3, 3), 0)
        denoise_desc = "MRI Percentile Clip + Gaussian Smoothing (3x3)"
        clip_limit = 2.4
    else:
        denoised = cv2.bilateralFilter(gray_raw, d=5, sigmaColor=25, sigmaSpace=25)
        denoise_desc = "OpenCV Bilateral Edge-Preserving Filter (d=5)"
        clip_limit = 2.0

    if apply_clahe:
        clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=(8, 8))
        gray_processed = clahe.apply(denoised)
    else:
        gray_processed = denoised

    max_dim = 1024
    if max(orig_h, orig_w) > max_dim:
        scale = max_dim / float(max(orig_h, orig_w))
        display_gray = cv2.resize(
            gray_processed,
            (int(orig_w * scale), int(orig_h * scale)),
            interpolation=cv2.INTER_AREA,
        )
    else:
        display_gray = gray_processed

    rgb_display = cv2.cvtColor(display_gray, cv2.COLOR_GRAY2RGB)

    preprocessing_info = {
        "modality": "Brain MRI" if modality == "brain_mri" else "Chest X-Ray",
        "original_resolution": f"{orig_w}x{orig_h}",
        "display_resolution": f"{rgb_display.shape[1]}x{rgb_display.shape[0]}",
        "clahe_applied": apply_clahe,
        "denoising": denoise_desc,
        "mean_intensity": round(float(gray_processed.mean()), 2),
        "std_intensity": round(float(gray_processed.std()), 2),
        "slice_count": slice_count,
    }

    return (
        rgb_display,
        gray_processed,
        file_format,
        dicom_metadata,
        preprocessing_info,
        qa_score,
        qa_label,
        qa_metrics,
    )


def save_rgb_png(rgb_array: np.ndarray, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgb_array).save(out_path, format="PNG", optimize=True)

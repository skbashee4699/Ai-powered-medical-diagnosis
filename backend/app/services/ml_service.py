from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import cv2
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

try:
    import torchxrayvision as xrv

    XRV_AVAILABLE = True
except Exception:
    XRV_AVAILABLE = False

try:
    import timm

    TIMM_AVAILABLE = True
except Exception:
    TIMM_AVAILABLE = False

try:
    from monai.networks.nets import DenseNet121 as MonaiDenseNet121
    from monai.transforms import Compose, Resize, ScaleIntensity

    MONAI_AVAILABLE = True
except Exception as exc:
    logger.warning("MONAI unavailable with current PyTorch runtime (%s); using PyTorch/timm fallback.", exc)
    MONAI_AVAILABLE = False


CXR_STANDARD_FINDINGS = [
    "Atelectasis",
    "Cardiomegaly",
    "Consolidation",
    "Edema",
    "Effusion",
    "Emphysema",
    "Fibrosis",
    "Hernia",
    "Infiltration",
    "Mass",
    "Nodule",
    "Pleural_Thickening",
    "Pneumonia",
    "Pneumothorax",
]

BRAIN_MRI_FINDINGS = [
    "No Tumor / Normal",
    "Glioma Tumor",
    "Meningioma Tumor",
    "Pituitary Tumor",
    "Edema / Swelling",
    "Ischemic Change",
]

EMERGENT_FINDINGS = {"Pneumothorax", "Edema", "Mass", "Glioma Tumor", "Ischemic Change"}

FINDING_DESCRIPTIONS = {
    "Pneumonia": "Pulmonary airspace opacification or consolidation consistent with potential infectious or inflammatory pneumonia.",
    "Effusion": "Possible pleural effusion presenting as blunting of the costophrenic angle or dependent thoracic opacity.",
    "Cardiomegaly": "Increased cardiothoracic ratio suggestive of cardiac silhouette enlargement.",
    "Pneumothorax": "Emergent alert: possible air within the pleural space; inspect pleural line margin and lung markings immediately.",
    "Consolidation": "Increased parenchymal attenuation obscuring pulmonary vascular margins.",
    "Atelectasis": "Volume loss pattern or linear/subsegmental collapse within a pulmonary lobe.",
    "Edema": "Bilateral perihilar haziness or vascular redistribution suggestive of pulmonary edema.",
    "Infiltration": "Non-specific interstitial or alveolar pulmonary opacity.",
    "Lung Opacity": "Localized or diffuse radiopaque region within the lung parenchyma.",
    "Lung Lesion": "Focal pulmonary density requiring dedicated radiographic or CT correlation.",
    "Mass": "Focal opacity >3 cm; recommend follow-up cross-sectional imaging (CT) and clinical correlation.",
    "Nodule": "Well- or ill-defined rounded pulmonary opacity; compare with prior imaging.",
    "Emphysema": "Hyperinflation or hyperlucency pattern suggestive of parenchymal destruction.",
    "Fibrosis": "Reticular interstitial markings consistent with potential fibrotic remodeling.",
    "Pleural_Thickening": "Localized or diffuse pleural margin thickening.",
    "Fracture": "Potential osseous cortical discontinuity along ribs or thoracic cage.",
    "Hernia": "Retrocardiac or diaphragmatic contour abnormality suggestive of hiatal hernia.",
    "Enlarged Cardiomediastinum": "Widened mediastinal or cardiomediastinal silhouette contour.",
    "Glioma Tumor": "Neuro-MRI activation pattern suggestive of intra-axial glial lesion; requires specialist contrast MRI review.",
    "Meningioma Tumor": "Extra-axial dural-based mass feature activation pattern; correlate with contrast-enhanced T1 sequences.",
    "Pituitary Tumor": "Sellar / parasellar region attention activation; recommend dedicated pituitary MRI protocol.",
    "No Tumor / Normal": "No prominent neoplastic lesion activation detected across cortical and subcortical slices.",
    "Edema / Swelling": "Hyperintense perilesional or parenchymal signal region consistent with possible edema.",
    "Ischemic Change": "Focal parenchymal intensity asymmetry; urgent clinical correlation recommended.",
}


@dataclass
class ModelSpec:
    id: str
    name: str
    modality: str
    architecture: str
    framework: str
    weights_source: str
    input_size: int
    in_channels: int
    is_clinical_cxr: bool
    description: str
    findings: list[str]


MODEL_CATALOG: dict[str, ModelSpec] = {
    "densenet121_cxr": ModelSpec(
        id="densenet121_cxr",
        name="DenseNet121 (Clinical CXR)",
        modality="chest_xray",
        architecture="DenseNet-121",
        framework="PyTorch + TorchXRayVision",
        weights_source="densenet121-res224-all (CheXpert, MIMIC-CXR, PadChest, NIH14, RSNA)",
        input_size=224,
        in_channels=1,
        is_clinical_cxr=True,
        description="Pretrained clinical multi-pathology Chest X-ray model predicting 18 thoracic findings including Pneumonia, Effusion, Cardiomegaly, and Pneumothorax.",
        findings=CXR_STANDARD_FINDINGS + ["Fracture", "Lung Lesion", "Lung Opacity", "Enlarged Cardiomediastinum"],
    ),
    "resnet50_cxr": ModelSpec(
        id="resnet50_cxr",
        name="ResNet50 (Clinical CXR / Vision)",
        modality="chest_xray",
        architecture="ResNet-50",
        framework="PyTorch + TorchXRayVision / timm",
        weights_source="resnet50-res512-all (Clinical CXR) with ImageNet fallback",
        input_size=512,
        in_channels=1,
        is_clinical_cxr=True,
        description="High-resolution residual network optimized for subtle radiographic findings and crisp Grad-CAM++ localization.",
        findings=CXR_STANDARD_FINDINGS + ["Fracture", "Lung Lesion", "Lung Opacity", "Enlarged Cardiomediastinum"],
    ),
    "efficientnet_b0": ModelSpec(
        id="efficientnet_b0",
        name="EfficientNet-B0 (CXR Transfer)",
        modality="chest_xray",
        architecture="EfficientNet-B0",
        framework="PyTorch + timm",
        weights_source="ImageNet-1K pretrained backbone (ready for CXR fine-tuning)",
        input_size=224,
        in_channels=3,
        is_clinical_cxr=False,
        description="Fast compound-scaled CNN ideal for CPU screening benchmarks, ablation studies, and custom Pneumonia/TB fine-tuning.",
        findings=CXR_STANDARD_FINDINGS,
    ),
    "monai_densenet121": ModelSpec(
        id="monai_densenet121",
        name="MONAI DenseNet121 (CXR Pipeline)",
        modality="chest_xray",
        architecture="MONAI DenseNet-121 (2D)",
        framework="PyTorch + MONAI / timm",
        weights_source="MONAI 2D architecture (auto-fallback to timm DenseNet121 on PyTorch 2.16+)",
        input_size=224,
        in_channels=1,
        is_clinical_cxr=False,
        description="Medical imaging pipeline wrapper ready for MONAI bundle training and 2D/3D radiology workflows.",
        findings=CXR_STANDARD_FINDINGS,
    ),
    "brain_mri_resnet50": ModelSpec(
        id="brain_mri_resnet50",
        name="Brain MRI ResNet50 (Neuro)",
        modality="brain_mri",
        architecture="ResNet-50 (Neuro MRI Head)",
        framework="PyTorch + timm",
        weights_source="ImageNet-1K pretrained backbone (fine-tuneable on BraTS / Brain Tumor MRI)",
        input_size=224,
        in_channels=3,
        is_clinical_cxr=False,
        description="Multi-class Brain MRI screening backbone targeting Glioma, Meningioma, Pituitary tumors, Edema, and Ischemic changes.",
        findings=BRAIN_MRI_FINDINGS,
    ),
    "brain_mri_efficientnet": ModelSpec(
        id="brain_mri_efficientnet",
        name="Brain MRI EfficientNet-B0 (Neuro)",
        modality="brain_mri",
        architecture="EfficientNet-B0 (Neuro MRI Head)",
        framework="PyTorch + timm",
        weights_source="ImageNet-1K pretrained backbone (fine-tuneable on Brain MRI datasets)",
        input_size=224,
        in_channels=3,
        is_clinical_cxr=False,
        description="Lightweight Brain MRI classifier ideal for fast slice-by-slice CPU prototyping and Grad-CAM++ visualization.",
        findings=BRAIN_MRI_FINDINGS,
    ),
}


class HookXAI:
    """Architecture-agnostic PyTorch XAI engine supporting Grad-CAM, Grad-CAM++, and LayerCAM."""

    def __init__(self, model: nn.Module, target_layer: nn.Module):
        self.model = model
        self.target_layer = target_layer
        self.activations: torch.Tensor | None = None
        self.gradients: torch.Tensor | None = None
        self._handles: list[Any] = []

    def _forward_hook(self, _module: nn.Module, _inp: Any, output: torch.Tensor):
        self.activations = output.detach()

    def _backward_hook(self, _module: nn.Module, _grad_in: Any, grad_out: tuple[torch.Tensor, ...]):
        self.gradients = grad_out[0].detach()

    def generate(
        self,
        input_tensor: torch.Tensor,
        class_idx: int,
        output_size: tuple[int, int],
        method: str = "gradcam++",
    ) -> np.ndarray:
        self.activations = None
        self.gradients = None
        h1 = self.target_layer.register_forward_hook(self._forward_hook)
        h2 = self.target_layer.register_full_backward_hook(self._backward_hook)
        self._handles = [h1, h2]

        try:
            self.model.zero_grad(set_to_none=True)
            logits = self.model(input_tensor)
            score = logits[class_idx] if logits.ndim == 1 else logits[0, class_idx]
            score.backward()

            if self.activations is None or self.gradients is None:
                raise RuntimeError("XAI hooks did not capture activations or gradients.")

            acts = self.activations  # [1, C, H, W]
            grads = self.gradients   # [1, C, H, W]
            method_key = (method or "gradcam++").lower()

            if method_key == "layercam":
                cam = (F.relu(grads) * acts).sum(dim=1, keepdim=True)
            elif method_key == "gradcam++":
                grads_sq = grads.pow(2)
                grads_cu = grads.pow(3)
                sum_acts = acts.sum(dim=(2, 3), keepdim=True)
                eps = 1e-7
                alpha = grads_sq / (2.0 * grads_sq + sum_acts * grads_cu + eps)
                weights = (alpha * F.relu(grads)).sum(dim=(2, 3), keepdim=True)
                cam = (weights * acts).sum(dim=1, keepdim=True)
            else:
                weights = grads.mean(dim=(2, 3), keepdim=True)
                cam = (weights * acts).sum(dim=1, keepdim=True)

            cam = F.relu(cam)
            cam = F.interpolate(cam, size=output_size, mode="bilinear", align_corners=False)
            cam_np = cam[0, 0].cpu().numpy()
            cam_min, cam_max = float(cam_np.min()), float(cam_np.max())
            if cam_max - cam_min > 1e-6:
                cam_np = (cam_np - cam_min) / (cam_max - cam_min)
            else:
                cam_np = np.zeros(output_size, dtype=np.float32)
            return cam_np.astype(np.float32)
        finally:
            for handle in self._handles:
                handle.remove()
            self._handles.clear()
            self.model.zero_grad(set_to_none=True)


def _find_target_layer(model: nn.Module, model_id: str) -> nn.Module:
    if model_id in {"densenet121_cxr", "monai_densenet121"}:
        if hasattr(model, "features") and hasattr(model.features, "denseblock4"):
            return model.features.denseblock4
    if model_id in {"resnet50_cxr", "brain_mri_resnet50"}:
        if hasattr(model, "layer4"):
            return model.layer4[-1]
        if hasattr(model, "model") and hasattr(model.model, "layer4"):
            return model.model.layer4[-1]
    if model_id in {"efficientnet_b0", "brain_mri_efficientnet"}:
        if hasattr(model, "conv_head"):
            return model.conv_head

    last_conv = None
    for module in model.modules():
        if isinstance(module, nn.Conv2d):
            last_conv = module
    if last_conv is None:
        raise RuntimeError(f"No Conv2d layer found for XAI on model '{model_id}'.")
    return last_conv


def _create_deterministic_head(in_features: int, out_features: int, seed: int = 42) -> nn.Linear:
    gen = torch.Generator().manual_seed(seed)
    layer = nn.Linear(in_features, out_features)
    nn.init.xavier_uniform_(layer.weight, generator=gen)
    nn.init.zeros_(layer.bias)
    return layer


def _render_cam_visuals(
    rgb_display: np.ndarray,
    cam_map: np.ndarray,
    threshold: float = 0.58,
) -> tuple[np.ndarray, np.ndarray, list[dict[str, Any]]]:
    h, w = rgb_display.shape[:2]
    cam_uint8 = np.uint8(np.clip(cam_map * 255.0, 0, 255))
    heatmap_bgr = cv2.applyColorMap(cam_uint8, cv2.COLORMAP_TURBO if hasattr(cv2, "COLORMAP_TURBO") else cv2.COLORMAP_JET)
    heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB)

    alpha_map = np.clip((cam_map - 0.14) / 0.86, 0.0, 1.0)[..., np.newaxis] * 0.52
    overlay_rgb = (
        rgb_display.astype(np.float32) * (1.0 - alpha_map)
        + heatmap_rgb.astype(np.float32) * alpha_map
    )
    overlay_rgb = np.clip(overlay_rgb, 0, 255).astype(np.uint8)

    mask = np.uint8(cam_map >= threshold) * 255
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)

    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    roi_boxes: list[dict[str, Any]] = []
    min_area = h * w * 0.008

    for cnt in sorted(contours, key=cv2.contourArea, reverse=True)[:4]:
        area = cv2.contourArea(cnt)
        if area < min_area:
            continue
        x, y, bw, bh = cv2.boundingRect(cnt)
        mean_act = float(cam_map[y : y + bh, x : x + bw].mean())
        peak_act = float(cam_map[y : y + bh, x : x + bw].max())
        roi_boxes.append(
            {
                "x": round(x / w, 4),
                "y": round(y / h, 4),
                "width": round(bw / w, 4),
                "height": round(bh / h, 4),
                "mean_activation": round(mean_act, 3),
                "peak_activation": round(peak_act, 3),
            }
        )
        # Clean sky-blue clinical ROI box
        cv2.rectangle(overlay_rgb, (x, y), (x + bw, y + bh), (14, 165, 233), 2)

    return heatmap_rgb, overlay_rgb, roi_boxes


class MedicalModelManager:
    """Lazy-loading, caching manager for PyTorch CXR & Brain MRI models + XAI."""

    def __init__(self) -> None:
        self.device = torch.device(
            "cuda" if settings.DEVICE == "cuda" and torch.cuda.is_available() else "cpu"
        )
        self._cache: dict[str, dict[str, Any]] = {}

    def list_models(self) -> list[dict[str, Any]]:
        return [
            {
                "id": spec.id,
                "name": spec.name,
                "modality": spec.modality,
                "architecture": spec.architecture,
                "framework": spec.framework,
                "weights_source": spec.weights_source,
                "input_size": spec.input_size,
                "in_channels": spec.in_channels,
                "is_clinical_cxr": spec.is_clinical_cxr,
                "description": spec.description,
                "findings_count": len(spec.findings),
                "findings": spec.findings,
            }
            for spec in MODEL_CATALOG.values()
        ]

    def _load_model(self, model_id: str) -> dict[str, Any]:
        if model_id in self._cache:
            return self._cache[model_id]
        if model_id not in MODEL_CATALOG:
            raise ValueError(f"Unknown model '{model_id}'. Available: {list(MODEL_CATALOG.keys())}")

        spec = MODEL_CATALOG[model_id]
        logger.info("Loading model '%s' on device '%s'...", model_id, self.device)
        labels = list(spec.findings)
        is_xrv_logits = False
        actual_source = spec.weights_source
        input_size = spec.input_size
        in_channels = spec.in_channels
        is_clinical = spec.is_clinical_cxr

        if model_id == "densenet121_cxr":
            if XRV_AVAILABLE and settings.ALLOW_WEIGHT_DOWNLOAD:
                try:
                    model = xrv.models.DenseNet(weights="densenet121-res224-all")
                    labels = list(model.pathologies)
                    is_xrv_logits = True
                    actual_source = "TorchXRayVision densenet121-res224-all"
                except Exception as exc:
                    logger.warning("Failed to load TorchXRayVision DenseNet121: %s.", exc)
                    model = self._load_timm_fallback("densenet121", len(CXR_STANDARD_FINDINGS))
                    labels = CXR_STANDARD_FINDINGS
                    is_clinical = False
                    in_channels = 3
                    actual_source = "ImageNet DenseNet121 fallback"
            else:
                model = self._load_timm_fallback("densenet121", len(CXR_STANDARD_FINDINGS))
                labels = CXR_STANDARD_FINDINGS
                is_clinical = False
                in_channels = 3

        elif model_id == "resnet50_cxr":
            loaded = False
            if XRV_AVAILABLE and settings.ALLOW_WEIGHT_DOWNLOAD:
                try:
                    model = xrv.models.ResNet(weights="resnet50-res512-all")
                    labels = list(model.pathologies)
                    is_xrv_logits = True
                    input_size = 512
                    in_channels = 1
                    actual_source = "TorchXRayVision resnet50-res512-all"
                    loaded = True
                except Exception as exc:
                    logger.warning("Failed to load TorchXRayVision ResNet50: %s.", exc)
            if not loaded:
                model = self._load_timm_fallback("resnet50", len(CXR_STANDARD_FINDINGS))
                labels = CXR_STANDARD_FINDINGS
                is_clinical = False
                in_channels = 3
                input_size = 224
                actual_source = "ImageNet ResNet50 backbone (transfer-ready)"

        elif model_id == "efficientnet_b0":
            model = self._load_timm_fallback("efficientnet_b0", len(CXR_STANDARD_FINDINGS))
            labels = CXR_STANDARD_FINDINGS
            in_channels = 3
            input_size = 224

        elif model_id == "monai_densenet121":
            if MONAI_AVAILABLE:
                model = MonaiDenseNet121(
                    spatial_dims=2,
                    in_channels=1,
                    out_channels=len(CXR_STANDARD_FINDINGS),
                    pretrained=False,
                )
                actual_source = "MONAI 2D DenseNet121 (ready for training)"
            else:
                model = self._load_timm_fallback("densenet121", len(CXR_STANDARD_FINDINGS))
                in_channels = 3
                actual_source = "timm DenseNet121 fallback (MONAI incompatible with PyTorch 2.16)"
            labels = CXR_STANDARD_FINDINGS

        elif model_id == "brain_mri_resnet50":
            model = self._load_timm_fallback("resnet50", len(BRAIN_MRI_FINDINGS))
            labels = BRAIN_MRI_FINDINGS
            in_channels = 3
            input_size = 224

        elif model_id == "brain_mri_efficientnet":
            model = self._load_timm_fallback("efficientnet_b0", len(BRAIN_MRI_FINDINGS))
            labels = BRAIN_MRI_FINDINGS
            in_channels = 3
            input_size = 224
        else:
            raise ValueError(f"Unsupported model id: {model_id}")

        model.eval()
        model.to(self.device)

        entry = {
            "model": model,
            "labels": labels,
            "is_xrv": is_xrv_logits,
            "is_clinical": is_clinical,
            "modality": spec.modality,
            "weights_source": actual_source,
            "input_size": input_size,
            "in_channels": in_channels,
        }
        self._cache[model_id] = entry
        return entry

    def _load_timm_fallback(self, arch: str, num_classes: int) -> nn.Module:
        if TIMM_AVAILABLE:
            try:
                return timm.create_model(
                    arch,
                    pretrained=settings.ALLOW_WEIGHT_DOWNLOAD,
                    num_classes=num_classes,
                )
            except Exception as exc:
                logger.warning("Failed to download timm weights for %s: %s.", arch, exc)
                return timm.create_model(arch, pretrained=False, num_classes=num_classes)

        import torchvision.models as tv_models

        if arch == "resnet50":
            m = tv_models.resnet50(weights=None)
            m.fc = _create_deterministic_head(m.fc.in_features, num_classes)
            return m
        m = tv_models.densenet121(weights=None)
        m.classifier = _create_deterministic_head(m.classifier.in_features, num_classes)
        return m

    def _preprocess(self, gray_image: np.ndarray, model_entry: dict[str, Any]) -> torch.Tensor:
        size = model_entry["input_size"]
        if model_entry["is_xrv"] and XRV_AVAILABLE:
            img = xrv.datasets.normalize(gray_image, 255)
            img = cv2.resize(img, (size, size), interpolation=cv2.INTER_AREA)
            return torch.from_numpy(img).float().unsqueeze(0).unsqueeze(0).to(self.device)

        if model_entry["in_channels"] == 1:
            if MONAI_AVAILABLE:
                transforms = Compose([ScaleIntensity(), Resize((size, size))])
                img_np = gray_image.astype(np.float32)[np.newaxis, ...]
                return torch.as_tensor(transforms(img_np), dtype=torch.float32).unsqueeze(0).to(self.device)
            resized = cv2.resize(gray_image, (size, size), interpolation=cv2.INTER_AREA)
            return torch.from_numpy(resized.astype(np.float32) / 255.0).unsqueeze(0).unsqueeze(0).to(self.device)

        resized = cv2.resize(gray_image, (size, size), interpolation=cv2.INTER_AREA)
        rgb = cv2.cvtColor(resized, cv2.COLOR_GRAY2RGB).astype(np.float32) / 255.0
        mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
        rgb = (rgb - mean) / std
        return torch.from_numpy(rgb).permute(2, 0, 1).unsqueeze(0).to(self.device)

    def _forward_probs(self, model: nn.Module, tensor: torch.Tensor, is_xrv: bool) -> np.ndarray:
        with torch.no_grad():
            outputs = model(tensor)[0].detach().cpu().float()
            if not is_xrv or float(outputs.min()) < 0.0 or float(outputs.max()) > 1.0:
                outputs = torch.sigmoid(outputs)
        return np.clip(outputs.numpy(), 0.0, 1.0)

    def predict_and_explain(
        self,
        rgb_display: np.ndarray,
        gray_processed: np.ndarray,
        model_id: str,
        target_finding: str = "auto",
        cam_method: str = "gradcam++",
        enable_uncertainty_tta: bool = True,
        high_risk_threshold: float = 68.0,
        moderate_risk_threshold: float = 42.0,
        uncertainty_review_threshold: float = 12.0,
        image_quality_label: str = "Good",
        heatmap_out_path: Path | None = None,
        overlay_out_path: Path | None = None,
    ) -> dict[str, Any]:
        start_time = time.perf_counter()
        entry = self._load_model(model_id)
        model = entry["model"]
        labels: list[str] = entry["labels"]

        input_tensor = self._preprocess(gray_processed, entry)
        base_probs = self._forward_probs(model, input_tensor, entry["is_xrv"])

        # Test-Time Augmentation (TTA) epistemic/perturbation uncertainty check
        uncertainty_score = 0.0
        if enable_uncertainty_tta:
            tta_preds = [base_probs]
            bright = np.clip(gray_processed.astype(np.float32) * 1.08, 0, 255).astype(np.uint8)
            dim = np.clip(gray_processed.astype(np.float32) * 0.92, 0, 255).astype(np.uint8)
            for aug_img in (bright, dim):
                aug_t = self._preprocess(aug_img, entry)
                tta_preds.append(self._forward_probs(model, aug_t, entry["is_xrv"]))
            stacked = np.stack(tta_preds, axis=0)
            # Use max std across top finding expressed in percentage points (0-100 scale)
            top_idx_tmp = int(np.argmax(base_probs))
            uncertainty_score = round(float(stacked[:, top_idx_tmp].std() * 100.0 * 2.2), 2)
            probs_np = stacked.mean(axis=0)
        else:
            probs_np = base_probs

        probabilities = {
            label: round(float(prob) * 100.0, 2)
            for label, prob in zip(labels, probs_np)
            if label and label.strip()
        }

        sorted_findings = sorted(probabilities.items(), key=lambda kv: kv[1], reverse=True)
        top_label, top_conf = sorted_findings[0]

        if target_finding and target_finding != "auto" and target_finding in labels:
            cam_label = target_finding
        else:
            cam_label = top_label
        cam_idx = labels.index(cam_label)

        # Compute XAI saliency map (Grad-CAM / Grad-CAM++ / LayerCAM)
        cam_input = input_tensor.clone().detach().requires_grad_(True)
        try:
            target_layer = _find_target_layer(model, model_id)
            xai = HookXAI(model, target_layer)
            cam_map = xai.generate(
                cam_input,
                class_idx=cam_idx,
                output_size=(rgb_display.shape[0], rgb_display.shape[1]),
                method=cam_method,
            )
        except Exception as exc:
            logger.exception("XAI (%s) failed on %s: %s", cam_method, model_id, exc)
            cam_map = np.zeros((rgb_display.shape[0], rgb_display.shape[1]), dtype=np.float32)

        heatmap_rgb, overlay_rgb, roi_boxes = _render_cam_visuals(rgb_display, cam_map)

        if heatmap_out_path is not None:
            Image.fromarray(heatmap_rgb).save(heatmap_out_path, format="PNG", optimize=True)
        if overlay_out_path is not None:
            Image.fromarray(overlay_rgb).save(overlay_out_path, format="PNG", optimize=True)

        # Risk tier & emergency triage scoring
        if top_conf >= high_risk_threshold:
            risk_level = "High"
        elif top_conf >= moderate_risk_threshold:
            risk_level = "Moderate"
        else:
            risk_level = "Low"

        is_emergent = bool(
            entry["is_clinical"]
            and (
                (top_label in EMERGENT_FINDINGS and top_conf >= moderate_risk_threshold)
                or top_conf >= max(high_risk_threshold + 8.0, 78.0)
            )
        )
        triage_priority = 3 if is_emergent else 2 if risk_level == "High" else 1

        needs_mandatory_review = bool(
            is_emergent
            or uncertainty_score >= uncertainty_review_threshold
            or image_quality_label == "Low Quality"
            or (40.0 <= top_conf <= 55.0)
        )

        top_3_text = ", ".join(f"{name} ({score:.1f}%)" for name, score in sorted_findings[:3])
        finding_note = FINDING_DESCRIPTIONS.get(
            cam_label,
            "Deep convolutional feature activation detected across radiographic regions.",
        )

        if entry["is_clinical"]:
            summary = (
                f"Primary AI finding: {top_label} ({top_conf:.1f}% probability, {risk_level} risk). "
                f"Differential highlights: {top_3_text}. "
                f"{cam_method.upper()} visualizes regions influencing '{cam_label}'. "
                f"Uncertainty index: ±{uncertainty_score:.1f}%. {finding_note}"
            )
        else:
            summary = (
                f"NOTE: '{MODEL_CATALOG[model_id].name}' is running on a transfer/demo backbone "
                f"({entry['weights_source']}) ready for domain fine-tuning. "
                f"Top activation: {top_label} ({top_conf:.1f}%, ±{uncertainty_score:.1f}% uncertainty). "
                f"{cam_method.upper()} localized {len(roi_boxes)} ROI region(s) for '{cam_label}'. "
                f"Select 'DenseNet121 (Clinical CXR)' for pretrained clinical Chest X-ray scoring."
            )

        elapsed_ms = (time.perf_counter() - start_time) * 1000.0

        return {
            "model_id": model_id,
            "model_name": MODEL_CATALOG[model_id].name,
            "modality": entry["modality"],
            "cam_method": cam_method,
            "weights_source": entry["weights_source"],
            "is_clinical_cxr": entry["is_clinical"],
            "target_finding": cam_label,
            "primary_prediction": top_label,
            "confidence_score": round(float(top_conf), 2),
            "risk_level": risk_level,
            "triage_priority": triage_priority,
            "is_emergent": is_emergent,
            "uncertainty_score": uncertainty_score,
            "needs_mandatory_review": needs_mandatory_review,
            "probabilities": dict(sorted_findings),
            "roi_boxes": roi_boxes,
            "clinical_summary": summary,
            "inference_time_ms": round(elapsed_ms, 1),
        }


model_manager = MedicalModelManager()

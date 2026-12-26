from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import STORAGE_DIR, get_settings
from app.database import DB_BACKEND, init_db
from app.routers import admin_routes, auth_routes, diagnosis_routes, patient_routes
from app.services.dicom_service import PYDICOM_AVAILABLE
from app.services.ml_service import MONAI_AVAILABLE, TIMM_AVAILABLE, XRV_AVAILABLE, model_manager

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=f"{settings.APP_NAME} API",
    version="2.0.0",
    description=(
        "White-Label Hospital AI Medical Diagnosis Platform — Chest X-Ray & Brain MRI, "
        "Grad-CAM / Grad-CAM++ / LayerCAM, Uncertainty Quantification, Triage Worklist, "
        "HL7 FHIR R4 Export, Admin RBAC, Audit Logs, DICOM, and PDF Reports."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/storage", StaticFiles(directory=str(STORAGE_DIR)), name="storage")

app.include_router(auth_routes.router)
app.include_router(patient_routes.router)
app.include_router(diagnosis_routes.router)
app.include_router(admin_routes.router)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "version": "2.0.0",
        "database_backend": DB_BACKEND,
        "device": str(model_manager.device),
        "capabilities": {
            "dicom_pydicom": PYDICOM_AVAILABLE,
            "monai": MONAI_AVAILABLE,
            "torchxrayvision": XRV_AVAILABLE,
            "timm": TIMM_AVAILABLE,
            "grad_cam_plus_plus": True,
            "uncertainty_tta": True,
            "fhir_r4_export": True,
            "pdf_reports": True,
            "multi_modality_mri": True,
        },
    }

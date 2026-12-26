from __future__ import annotations

import uuid
from collections import Counter
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.config import HEATMAPS_DIR, REPORTS_DIR, UPLOADS_DIR, get_settings
from app.database import DB_BACKEND, get_db, get_system_settings
from app.models import DiagnosisStudy, Patient, User
from app.schemas import (
    DashboardStatsResponse,
    ModelInfoResponse,
    PriorComparisonItem,
    StudyResponse,
    StudyReviewUpdate,
    SystemSettingsResponse,
)
from app.services.audit_service import log_event
from app.services.dicom_service import load_medical_image, save_rgb_png
from app.services.fhir_service import build_fhir_diagnostic_report
from app.services.ml_service import MODEL_CATALOG, model_manager
from app.services.pdf_service import generate_study_pdf

router = APIRouter(prefix="/api", tags=["Diagnosis & Studies"])
settings = get_settings()


def _to_storage_url(path_str: str | None) -> str | None:
    if not path_str:
        return None
    p = Path(path_str)
    try:
        rel = p.parts[-2:]
        return f"/storage/{rel[0]}/{rel[1]}"
    except Exception:
        return None


def _serialize_study(study: DiagnosisStudy) -> StudyResponse:
    return StudyResponse(
        id=study.id,
        study_uid=study.study_uid,
        patient_id=study.patient_id,
        patient_name=study.patient.full_name if study.patient else None,
        patient_mrn=study.patient.mrn if study.patient else None,
        clinician_id=study.clinician_id,
        clinician_name=study.clinician.full_name if study.clinician else None,
        modality=study.modality,
        original_filename=study.original_filename,
        file_format=study.file_format,
        image_url=_to_storage_url(study.image_path) or "",
        heatmap_url=_to_storage_url(study.heatmap_path),
        overlay_url=_to_storage_url(study.overlay_path),
        report_url=f"/api/studies/{study.id}/report",
        fhir_url=f"/api/studies/{study.id}/fhir",
        model_id=study.model_id,
        model_name=study.model_name,
        cam_method=study.cam_method,
        target_finding=study.target_finding,
        primary_prediction=study.primary_prediction,
        confidence_score=study.confidence_score,
        risk_level=study.risk_level,
        triage_priority=study.triage_priority,
        is_emergent=study.is_emergent,
        inference_time_ms=study.inference_time_ms,
        uncertainty_score=study.uncertainty_score,
        image_quality_score=study.image_quality_score,
        image_quality_label=study.image_quality_label,
        needs_mandatory_review=study.needs_mandatory_review,
        quality_metrics=study.quality_metrics,
        probabilities=study.probabilities or {},
        dicom_metadata=study.dicom_metadata,
        roi_boxes=study.roi_boxes,
        preprocessing_info=study.preprocessing_info,
        clinical_summary=study.clinical_summary,
        review_status=study.review_status,
        clinician_notes=study.clinician_notes,
        created_at=study.created_at,
    )


@router.get("/models", response_model=list[ModelInfoResponse])
def list_models():
    return model_manager.list_models()


@router.get("/settings/public", response_model=SystemSettingsResponse)
def get_public_settings(db: Session = Depends(get_db)):
    return SystemSettingsResponse.model_validate(get_system_settings(db))


@router.get("/stats", response_model=DashboardStatsResponse)
def get_dashboard_stats(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    cfg = get_system_settings(db)
    studies = (
        db.query(DiagnosisStudy)
        .options(joinedload(DiagnosisStudy.patient), joinedload(DiagnosisStudy.clinician))
        .order_by(DiagnosisStudy.created_at.desc())
        .all()
    )
    total_patients = db.query(Patient).count()

    high_risk = sum(1 for s in studies if s.risk_level == "High")
    mod_risk = sum(1 for s in studies if s.risk_level == "Moderate")
    low_risk = sum(1 for s in studies if s.risk_level == "Low")
    emergent_count = sum(1 for s in studies if s.is_emergent)
    mandatory_review_count = sum(1 for s in studies if s.needs_mandatory_review)
    dicom_count = sum(1 for s in studies if s.file_format == "DICOM")
    cxr_count = sum(1 for s in studies if s.modality == "chest_xray")
    mri_count = sum(1 for s in studies if s.modality == "brain_mri")
    pending = sum(1 for s in studies if s.review_status == "pending")
    confirmed = sum(1 for s in studies if s.review_status == "confirmed")
    flagged = sum(1 for s in studies if s.review_status == "flagged")
    avg_ms = round(sum(s.inference_time_ms for s in studies) / len(studies), 1) if studies else 0.0

    urgent_sorted = sorted(
        [s for s in studies if s.review_status != "confirmed"],
        key=lambda s: (s.triage_priority, int(s.review_status == "flagged"), s.confidence_score),
        reverse=True,
    )[:5]

    return DashboardStatsResponse(
        total_studies=len(studies),
        total_patients=total_patients,
        high_risk_count=high_risk,
        moderate_risk_count=mod_risk,
        low_risk_count=low_risk,
        emergent_count=emergent_count,
        mandatory_review_count=mandatory_review_count,
        dicom_count=dicom_count,
        cxr_count=cxr_count,
        mri_count=mri_count,
        pending_reviews=pending,
        confirmed_reviews=confirmed,
        flagged_reviews=flagged,
        avg_inference_ms=avg_ms,
        db_backend=DB_BACKEND,
        hospital_name=cfg.hospital_name,
        model_distribution=dict(Counter(s.model_name for s in studies)),
        finding_distribution=dict(Counter(s.primary_prediction for s in studies).most_common(6)),
        recent_studies=[_serialize_study(s) for s in studies[:6]],
        urgent_worklist=[_serialize_study(s) for s in urgent_sorted],
    )


@router.post("/diagnose", response_model=StudyResponse, status_code=status.HTTP_201_CREATED)
async def diagnose_image(
    file: UploadFile = File(...),
    modality: str = Form(default="chest_xray"),
    model_id: str = Form(default="densenet121_cxr"),
    cam_method: str = Form(default="gradcam++"),
    target_finding: str = Form(default="auto"),
    patient_id: int | None = Form(default=None),
    apply_clahe: bool = Form(default=True),
    enable_uncertainty: bool = Form(default=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cfg = get_system_settings(db)

    if modality not in {"chest_xray", "brain_mri"}:
        raise HTTPException(status_code=400, detail="Modality must be 'chest_xray' or 'brain_mri'.")
    if model_id not in MODEL_CATALOG:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown model '{model_id}'. Available: {list(MODEL_CATALOG.keys())}",
        )
    if cam_method not in {"gradcam", "gradcam++", "layercam"}:
        cam_method = "gradcam++"

    if patient_id is not None:
        patient = db.query(Patient).filter(Patient.id == patient_id).first()
        if not patient:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    try:
        (
            rgb_display,
            gray_processed,
            file_format,
            dicom_metadata,
            prep_info,
            qa_score,
            qa_label,
            qa_metrics,
        ) = load_medical_image(
            filename=file.filename or "scan.png",
            content=content,
            apply_clahe=apply_clahe,
            modality=modality,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    study_uid = f"MV-{uuid.uuid4().hex[:10].upper()}"
    image_out = UPLOADS_DIR / f"{study_uid}_input.png"
    heatmap_out = HEATMAPS_DIR / f"{study_uid}_heatmap.png"
    overlay_out = HEATMAPS_DIR / f"{study_uid}_overlay.png"

    save_rgb_png(rgb_display, image_out)

    result = model_manager.predict_and_explain(
        rgb_display=rgb_display,
        gray_processed=gray_processed,
        model_id=model_id,
        target_finding=target_finding,
        cam_method=cam_method,
        enable_uncertainty_tta=enable_uncertainty,
        high_risk_threshold=cfg.high_risk_threshold,
        moderate_risk_threshold=cfg.moderate_risk_threshold,
        uncertainty_review_threshold=cfg.uncertainty_review_threshold,
        image_quality_label=qa_label,
        heatmap_out_path=heatmap_out,
        overlay_out_path=overlay_out,
    )

    study = DiagnosisStudy(
        study_uid=study_uid,
        patient_id=patient_id,
        clinician_id=current_user.id,
        modality=modality,
        original_filename=file.filename or "scan.png",
        file_format=file_format,
        image_path=str(image_out),
        heatmap_path=str(heatmap_out),
        overlay_path=str(overlay_out),
        model_id=result["model_id"],
        model_name=result["model_name"],
        cam_method=result["cam_method"],
        target_finding=result["target_finding"],
        primary_prediction=result["primary_prediction"],
        confidence_score=result["confidence_score"],
        risk_level=result["risk_level"],
        triage_priority=result["triage_priority"],
        is_emergent=result["is_emergent"],
        inference_time_ms=result["inference_time_ms"],
        uncertainty_score=result["uncertainty_score"],
        image_quality_score=qa_score,
        image_quality_label=qa_label,
        needs_mandatory_review=result["needs_mandatory_review"],
        quality_metrics=qa_metrics,
        probabilities=result["probabilities"],
        dicom_metadata=dicom_metadata,
        roi_boxes=result["roi_boxes"],
        preprocessing_info=prep_info,
        clinical_summary=result["clinical_summary"],
    )
    db.add(study)
    db.commit()
    db.refresh(study)

    study_loaded = (
        db.query(DiagnosisStudy)
        .options(joinedload(DiagnosisStudy.patient), joinedload(DiagnosisStudy.clinician))
        .filter(DiagnosisStudy.id == study.id)
        .first()
    )

    pdf_path = REPORTS_DIR / f"{study_uid}_report.pdf"
    try:
        generate_study_pdf(study_loaded, pdf_path, hospital_name=cfg.hospital_name)
        study_loaded.report_path = str(pdf_path)
        db.commit()
    except Exception:
        pass

    log_event(
        db,
        current_user,
        "DIAGNOSE_SCAN",
        "study",
        study_uid,
        f"{modality} | {result['model_id']} | {result['cam_method']} | {result['primary_prediction']} ({result['confidence_score']}%)",
    )

    return _serialize_study(study_loaded)


@router.get("/studies", response_model=list[StudyResponse])
def list_studies(
    risk_level: str | None = Query(default=None),
    review_status: str | None = Query(default=None),
    modality: str | None = Query(default=None),
    sort: str = Query(default="recent"),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    query = db.query(DiagnosisStudy).options(
        joinedload(DiagnosisStudy.patient),
        joinedload(DiagnosisStudy.clinician),
    )
    if risk_level:
        query = query.filter(DiagnosisStudy.risk_level == risk_level)
    if review_status:
        query = query.filter(DiagnosisStudy.review_status == review_status)
    if modality:
        query = query.filter(DiagnosisStudy.modality == modality)

    if sort == "triage":
        query = query.order_by(
            DiagnosisStudy.triage_priority.desc(),
            DiagnosisStudy.confidence_score.desc(),
            DiagnosisStudy.created_at.desc(),
        )
    else:
        query = query.order_by(DiagnosisStudy.created_at.desc())

    studies = query.all()

    if search:
        term = search.strip().lower()
        studies = [
            s
            for s in studies
            if term in s.study_uid.lower()
            or term in s.original_filename.lower()
            or term in s.primary_prediction.lower()
            or (s.patient and (term in s.patient.full_name.lower() or term in s.patient.mrn.lower()))
        ]

    return [_serialize_study(s) for s in studies]


@router.get("/studies/{study_id}", response_model=StudyResponse)
def get_study(
    study_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    study = (
        db.query(DiagnosisStudy)
        .options(joinedload(DiagnosisStudy.patient), joinedload(DiagnosisStudy.clinician))
        .filter(DiagnosisStudy.id == study_id)
        .first()
    )
    if not study:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study not found.")
    log_event(db, current_user, "VIEW_STUDY", "study", study.study_uid, "Opened diagnostic study viewer")
    return _serialize_study(study)


@router.get("/studies/{study_id}/priors", response_model=list[PriorComparisonItem])
def get_prior_studies(
    study_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    study = db.query(DiagnosisStudy).filter(DiagnosisStudy.id == study_id).first()
    if not study:
        raise HTTPException(status_code=404, detail="Study not found.")
    if not study.patient_id:
        return []

    priors = (
        db.query(DiagnosisStudy)
        .options(joinedload(DiagnosisStudy.patient), joinedload(DiagnosisStudy.clinician))
        .filter(
            DiagnosisStudy.patient_id == study.patient_id,
            DiagnosisStudy.id != study.id,
            DiagnosisStudy.modality == study.modality,
        )
        .order_by(DiagnosisStudy.created_at.desc())
        .limit(5)
        .all()
    )

    items: list[PriorComparisonItem] = []
    cur_probs = study.probabilities or {}
    for p in priors:
        old_probs = p.probabilities or {}
        deltas = {}
        for label, cur_val in sorted(cur_probs.items(), key=lambda kv: kv[1], reverse=True)[:8]:
            if label in old_probs:
                deltas[label] = round(float(cur_val) - float(old_probs[label]), 2)
        items.append(PriorComparisonItem(study=_serialize_study(p), deltas=deltas))
    return items


@router.patch("/studies/{study_id}/review", response_model=StudyResponse)
def update_study_review(
    study_id: int,
    payload: StudyReviewUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cfg = get_system_settings(db)
    study = (
        db.query(DiagnosisStudy)
        .options(joinedload(DiagnosisStudy.patient), joinedload(DiagnosisStudy.clinician))
        .filter(DiagnosisStudy.id == study_id)
        .first()
    )
    if not study:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study not found.")

    study.review_status = payload.review_status
    study.clinician_notes = payload.clinician_notes
    db.commit()
    db.refresh(study)

    pdf_path = REPORTS_DIR / f"{study.study_uid}_report.pdf"
    try:
        generate_study_pdf(study, pdf_path, hospital_name=cfg.hospital_name)
        study.report_path = str(pdf_path)
        db.commit()
    except Exception:
        pass

    log_event(
        db,
        current_user,
        "REVIEW_STUDY",
        "study",
        study.study_uid,
        f"Updated review status to {payload.review_status}",
    )
    return _serialize_study(study)


@router.get("/studies/{study_id}/report")
def download_study_report(
    study_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cfg = get_system_settings(db)
    study = (
        db.query(DiagnosisStudy)
        .options(joinedload(DiagnosisStudy.patient), joinedload(DiagnosisStudy.clinician))
        .filter(DiagnosisStudy.id == study_id)
        .first()
    )
    if not study:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study not found.")

    pdf_path = REPORTS_DIR / f"{study.study_uid}_report.pdf"
    generate_study_pdf(study, pdf_path, hospital_name=cfg.hospital_name)
    study.report_path = str(pdf_path)
    db.commit()

    log_event(db, current_user, "EXPORT_PDF", "study", study.study_uid, "Downloaded PDF report")

    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename=f"{study.study_uid}_diagnostic_report.pdf",
    )


@router.get("/studies/{study_id}/fhir")
def export_study_fhir(
    study_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cfg = get_system_settings(db)
    study = (
        db.query(DiagnosisStudy)
        .options(joinedload(DiagnosisStudy.patient), joinedload(DiagnosisStudy.clinician))
        .filter(DiagnosisStudy.id == study_id)
        .first()
    )
    if not study:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study not found.")

    bundle = build_fhir_diagnostic_report(study, hospital_name=cfg.hospital_name)
    log_event(db, current_user, "EXPORT_FHIR", "study", study.study_uid, "Exported HL7 FHIR R4 Bundle")
    return JSONResponse(
        content=bundle,
        headers={"Content-Disposition": f'attachment; filename="{study.study_uid}_fhir_r4.json"'},
    )


@router.delete("/studies/{study_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_study(
    study_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    study = db.query(DiagnosisStudy).filter(DiagnosisStudy.id == study_id).first()
    if not study:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study not found.")

    uid = study.study_uid
    for path_str in (study.image_path, study.heatmap_path, study.overlay_path, study.report_path):
        if path_str:
            p = Path(path_str)
            if p.exists():
                try:
                    p.unlink()
                except OSError:
                    pass

    db.delete(study)
    db.commit()
    log_event(db, current_user, "DELETE_STUDY", "study", uid, "Deleted diagnostic study")
    return None

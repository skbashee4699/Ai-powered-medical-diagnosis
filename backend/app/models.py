from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(50), default="radiologist", nullable=False)  # admin, radiologist, physician, researcher
    department: Mapped[str | None] = mapped_column(String(120), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    studies: Mapped[list["DiagnosisStudy"]] = relationship(back_populates="clinician")
    audit_logs: Mapped[list["AuditLog"]] = relationship(back_populates="actor")


class Patient(Base):
    __tablename__ = "patients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    mrn: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sex: Mapped[str | None] = mapped_column(String(20), nullable=True)
    blood_group: Mapped[str | None] = mapped_column(String(10), nullable=True)
    clinical_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    studies: Mapped[list["DiagnosisStudy"]] = relationship(
        back_populates="patient",
        cascade="all, delete-orphan",
    )


class DiagnosisStudy(Base):
    __tablename__ = "diagnosis_studies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    study_uid: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    patient_id: Mapped[int | None] = mapped_column(ForeignKey("patients.id"), nullable=True, index=True)
    clinician_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)

    modality: Mapped[str] = mapped_column(String(40), default="chest_xray", nullable=False, index=True)  # chest_xray, brain_mri
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_format: Mapped[str] = mapped_column(String(20), nullable=False)  # DICOM, PNG, JPEG
    image_path: Mapped[str] = mapped_column(String(500), nullable=False)
    heatmap_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    overlay_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    report_path: Mapped[str | None] = mapped_column(String(500), nullable=True)

    model_id: Mapped[str] = mapped_column(String(80), nullable=False)
    model_name: Mapped[str] = mapped_column(String(160), nullable=False)
    cam_method: Mapped[str] = mapped_column(String(40), default="gradcam++", nullable=False)  # gradcam, gradcam++, layercam
    target_finding: Mapped[str] = mapped_column(String(120), nullable=False)
    primary_prediction: Mapped[str] = mapped_column(String(120), nullable=False)
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(30), nullable=False)  # Low, Moderate, High
    triage_priority: Mapped[int] = mapped_column(Integer, default=1, nullable=False, index=True)  # 3=STAT, 2=Urgent, 1=Routine
    is_emergent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    inference_time_ms: Mapped[float] = mapped_column(Float, nullable=False)

    # Safety: Uncertainty Quantification & Image Quality QA
    uncertainty_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    image_quality_score: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)
    image_quality_label: Mapped[str] = mapped_column(String(30), default="Good", nullable=False)
    needs_mandatory_review: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    quality_metrics: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    probabilities: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    dicom_metadata: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    roi_boxes: Mapped[list | None] = mapped_column(JSON, nullable=True)
    preprocessing_info: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    clinical_summary: Mapped[str | None] = mapped_column(Text, nullable=True)

    review_status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)  # pending, confirmed, flagged
    clinician_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    patient: Mapped["Patient | None"] = relationship(back_populates="studies")
    clinician: Mapped["User | None"] = relationship(back_populates="studies")


class SystemSetting(Base):
    __tablename__ = "system_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    hospital_name: Mapped[str] = mapped_column(String(200), default="MedVision Medical Center", nullable=False)
    high_risk_threshold: Mapped[float] = mapped_column(Float, default=68.0, nullable=False)
    moderate_risk_threshold: Mapped[float] = mapped_column(Float, default=42.0, nullable=False)
    uncertainty_review_threshold: Mapped[float] = mapped_column(Float, default=12.0, nullable=False)
    default_model_id: Mapped[str] = mapped_column(String(80), default="densenet121_cxr", nullable=False)
    default_cam_method: Mapped[str] = mapped_column(String(40), default="gradcam++", nullable=False)
    enable_clahe_default: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    enable_uncertainty_tta: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    actor_email: Mapped[str] = mapped_column(String(255), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(50), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    target_type: Mapped[str] = mapped_column(String(60), nullable=False)
    target_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    actor: Mapped["User | None"] = relationship(back_populates="audit_logs")

from datetime import datetime
from pydantic import BaseModel, EmailStr, Field


# --- Auth ---
class UserRegister(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="radiologist", max_length=50)
    department: str | None = Field(default=None, max_length=120)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str
    department: str | None
    is_active: bool = True
    created_at: datetime

    model_config = {"from_attributes": True}


class UserAdminUpdate(BaseModel):
    role: str | None = Field(default=None, pattern="^(admin|radiologist|physician|researcher)$")
    department: str | None = Field(default=None, max_length=120)
    is_active: bool | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# --- Patients ---
class PatientCreate(BaseModel):
    mrn: str = Field(..., min_length=2, max_length=64)
    full_name: str = Field(..., min_length=2, max_length=255)
    age: int | None = Field(default=None, ge=0, le=130)
    sex: str | None = Field(default=None, max_length=20)
    blood_group: str | None = Field(default=None, max_length=10)
    clinical_notes: str | None = None


class PatientResponse(BaseModel):
    id: int
    mrn: str
    full_name: str
    age: int | None
    sex: str | None
    blood_group: str | None = None
    clinical_notes: str | None
    created_at: datetime
    study_count: int = 0

    model_config = {"from_attributes": True}


# --- Studies / Diagnosis ---
class StudyReviewUpdate(BaseModel):
    review_status: str = Field(..., pattern="^(pending|confirmed|flagged)$")
    clinician_notes: str | None = None


class StudyResponse(BaseModel):
    id: int
    study_uid: str
    patient_id: int | None
    patient_name: str | None = None
    patient_mrn: str | None = None
    clinician_id: int | None
    clinician_name: str | None = None

    modality: str
    original_filename: str
    file_format: str
    image_url: str
    heatmap_url: str | None
    overlay_url: str | None
    report_url: str | None
    fhir_url: str | None = None

    model_id: str
    model_name: str
    cam_method: str
    target_finding: str
    primary_prediction: str
    confidence_score: float
    risk_level: str
    triage_priority: int
    is_emergent: bool
    inference_time_ms: float

    uncertainty_score: float
    image_quality_score: float
    image_quality_label: str
    needs_mandatory_review: bool
    quality_metrics: dict | None = None

    probabilities: dict[str, float]
    dicom_metadata: dict | None
    roi_boxes: list[dict] | None
    preprocessing_info: dict | None
    clinical_summary: str | None

    review_status: str
    clinician_notes: str | None
    created_at: datetime


class PriorComparisonItem(BaseModel):
    study: StudyResponse
    deltas: dict[str, float]


class ModelInfoResponse(BaseModel):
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
    findings_count: int
    findings: list[str]


class SystemSettingsResponse(BaseModel):
    id: int
    hospital_name: str
    high_risk_threshold: float
    moderate_risk_threshold: float
    uncertainty_review_threshold: float
    default_model_id: str
    default_cam_method: str
    enable_clahe_default: bool
    enable_uncertainty_tta: bool
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}


class SystemSettingsUpdate(BaseModel):
    hospital_name: str | None = Field(default=None, min_length=2, max_length=200)
    high_risk_threshold: float | None = Field(default=None, ge=30, le=99)
    moderate_risk_threshold: float | None = Field(default=None, ge=10, le=90)
    uncertainty_review_threshold: float | None = Field(default=None, ge=1, le=50)
    default_model_id: str | None = Field(default=None, max_length=80)
    default_cam_method: str | None = Field(default=None, pattern="^(gradcam|gradcam\\+\\+|layercam)$")
    enable_clahe_default: bool | None = None
    enable_uncertainty_tta: bool | None = None


class AuditLogResponse(BaseModel):
    id: int
    actor_email: str
    actor_role: str
    action: str
    target_type: str
    target_id: str | None
    details: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class AdminOverviewResponse(BaseModel):
    total_users: int
    active_users: int
    admin_count: int
    total_studies: int
    total_patients: int
    emergent_studies: int
    mandatory_review_count: int
    audit_events_count: int
    db_backend: str
    device: str
    hospital_name: str


class DashboardStatsResponse(BaseModel):
    total_studies: int
    total_patients: int
    high_risk_count: int
    moderate_risk_count: int
    low_risk_count: int
    emergent_count: int
    mandatory_review_count: int
    dicom_count: int
    cxr_count: int
    mri_count: int
    pending_reviews: int
    confirmed_reviews: int
    flagged_reviews: int
    avg_inference_ms: float
    db_backend: str
    hospital_name: str
    model_distribution: dict[str, int]
    finding_distribution: dict[str, int]
    recent_studies: list[StudyResponse]
    urgent_worklist: list[StudyResponse]

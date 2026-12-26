from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.database import DB_BACKEND, get_db, get_system_settings
from app.models import AuditLog, DiagnosisStudy, Patient, User
from app.schemas import (
    AdminOverviewResponse,
    AuditLogResponse,
    SystemSettingsResponse,
    SystemSettingsUpdate,
    UserAdminUpdate,
    UserResponse,
)
from app.services.audit_service import log_event
from app.services.ml_service import MODEL_CATALOG, model_manager

router = APIRouter(prefix="/api/admin", tags=["Admin Console"])


@router.get("/overview", response_model=AdminOverviewResponse)
def get_admin_overview(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    cfg = get_system_settings(db)
    return AdminOverviewResponse(
        total_users=db.query(User).count(),
        active_users=db.query(User).filter(User.is_active == True).count(),  # noqa: E712
        admin_count=db.query(User).filter(User.role == "admin").count(),
        total_studies=db.query(DiagnosisStudy).count(),
        total_patients=db.query(Patient).count(),
        emergent_studies=db.query(DiagnosisStudy).filter(DiagnosisStudy.is_emergent == True).count(),  # noqa: E712
        mandatory_review_count=db.query(DiagnosisStudy).filter(DiagnosisStudy.needs_mandatory_review == True).count(),  # noqa: E712
        audit_events_count=db.query(AuditLog).count(),
        db_backend=DB_BACKEND,
        device=str(model_manager.device),
        hospital_name=cfg.hospital_name,
    )


@router.get("/users", response_model=list[UserResponse])
def list_users(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return [
        UserResponse.model_validate(u)
        for u in db.query(User).order_by(User.created_at.desc()).all()
    ]


@router.patch("/users/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    payload: UserAdminUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    if user.id == admin.id and payload.is_active is False:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate themselves.")

    changes = []
    if payload.role is not None and payload.role != user.role:
        user.role = payload.role
        changes.append(f"role={payload.role}")
    if payload.department is not None:
        user.department = payload.department.strip() or None
        changes.append(f"department={user.department}")
    if payload.is_active is not None and payload.is_active != user.is_active:
        user.is_active = payload.is_active
        changes.append(f"is_active={payload.is_active}")

    db.commit()
    db.refresh(user)
    log_event(
        db,
        admin,
        "UPDATE_USER",
        "user",
        str(user.id),
        f"Updated {user.email}: {', '.join(changes) or 'no changes'}",
    )
    return UserResponse.model_validate(user)


@router.get("/settings", response_model=SystemSettingsResponse)
def get_settings_admin(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return SystemSettingsResponse.model_validate(get_system_settings(db))


@router.patch("/settings", response_model=SystemSettingsResponse)
def update_settings_admin(
    payload: SystemSettingsUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    cfg = get_system_settings(db)
    if payload.hospital_name is not None:
        cfg.hospital_name = payload.hospital_name.strip()
    if payload.high_risk_threshold is not None:
        cfg.high_risk_threshold = payload.high_risk_threshold
    if payload.moderate_risk_threshold is not None:
        cfg.moderate_risk_threshold = payload.moderate_risk_threshold
    if payload.uncertainty_review_threshold is not None:
        cfg.uncertainty_review_threshold = payload.uncertainty_review_threshold
    if payload.default_model_id is not None:
        if payload.default_model_id not in MODEL_CATALOG:
            raise HTTPException(status_code=400, detail="Invalid default_model_id.")
        cfg.default_model_id = payload.default_model_id
    if payload.default_cam_method is not None:
        cfg.default_cam_method = payload.default_cam_method
    if payload.enable_clahe_default is not None:
        cfg.enable_clahe_default = payload.enable_clahe_default
    if payload.enable_uncertainty_tta is not None:
        cfg.enable_uncertainty_tta = payload.enable_uncertainty_tta

    if cfg.moderate_risk_threshold >= cfg.high_risk_threshold:
        raise HTTPException(
            status_code=400,
            detail="moderate_risk_threshold must be lower than high_risk_threshold.",
        )

    db.commit()
    db.refresh(cfg)
    log_event(
        db,
        admin,
        "UPDATE_SETTINGS",
        "system_settings",
        "1",
        f"Updated settings: high={cfg.high_risk_threshold}, mod={cfg.moderate_risk_threshold}, model={cfg.default_model_id}, cam={cfg.default_cam_method}",
    )
    return SystemSettingsResponse.model_validate(cfg)


@router.get("/audit-logs", response_model=list[AuditLogResponse])
def list_audit_logs(
    action: str | None = Query(default=None),
    limit: int = Query(default=80, ge=1, le=250),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    query = db.query(AuditLog).order_by(AuditLog.created_at.desc())
    if action:
        query = query.filter(AuditLog.action == action)
    return [AuditLogResponse.model_validate(item) for item in query.limit(limit).all()]

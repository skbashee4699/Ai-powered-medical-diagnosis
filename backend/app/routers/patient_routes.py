from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import DiagnosisStudy, Patient, User
from app.schemas import PatientCreate, PatientResponse
from app.services.audit_service import log_event

router = APIRouter(prefix="/api/patients", tags=["Patients"])


@router.get("", response_model=list[PatientResponse])
def list_patients(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    rows = (
        db.query(Patient, func.count(DiagnosisStudy.id).label("study_count"))
        .outerjoin(DiagnosisStudy, DiagnosisStudy.patient_id == Patient.id)
        .group_by(Patient.id)
        .order_by(Patient.created_at.desc())
        .all()
    )
    results = []
    for patient, count in rows:
        item = PatientResponse.model_validate(patient)
        item.study_count = int(count or 0)
        results.append(item)
    return results


@router.post("", response_model=PatientResponse, status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = db.query(Patient).filter(Patient.mrn == payload.mrn.strip()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Patient with MRN '{payload.mrn}' already exists.",
        )

    patient = Patient(
        mrn=payload.mrn.strip(),
        full_name=payload.full_name.strip(),
        age=payload.age,
        sex=payload.sex.strip() if payload.sex else None,
        blood_group=payload.blood_group.strip() if payload.blood_group else None,
        clinical_notes=payload.clinical_notes.strip() if payload.clinical_notes else None,
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)

    log_event(
        db,
        current_user,
        "CREATE_PATIENT",
        "patient",
        patient.mrn,
        f"Registered patient {patient.full_name}",
    )

    res = PatientResponse.model_validate(patient)
    res.study_count = 0
    return res


@router.delete("/{patient_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")
    mrn = patient.mrn
    db.delete(patient)
    db.commit()
    log_event(db, current_user, "DELETE_PATIENT", "patient", mrn, "Deleted patient record")
    return None

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.models import DiagnosisStudy


def build_fhir_diagnostic_report(study: DiagnosisStudy, hospital_name: str = "MedVision Medical Center") -> dict[str, Any]:
    """
    Build an HL7 FHIR R4 Bundle containing Patient, ImagingStudy, Observation(s),
    and DiagnosticReport resources for EHR interoperability.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    patient_ref = f"Patient/{study.patient.mrn}" if study.patient else "Patient/anonymous"
    modality_code = "MR" if study.modality == "brain_mri" else "CR"
    modality_display = "Brain MRI" if study.modality == "brain_mri" else "Chest X-Ray"

    observations = []
    for idx, (finding, score) in enumerate(
        sorted((study.probabilities or {}).items(), key=lambda kv: kv[1], reverse=True)[:8],
        start=1,
    ):
        observations.append(
            {
                "fullUrl": f"urn:uuid:obs-{study.study_uid}-{idx}",
                "resource": {
                    "resourceType": "Observation",
                    "id": f"obs-{study.study_uid}-{idx}",
                    "status": "final" if study.review_status == "confirmed" else "preliminary",
                    "category": [
                        {
                            "coding": [
                                {
                                    "system": "http://terminology.hl7.org/CodeSystem/observation-category",
                                    "code": "imaging",
                                    "display": "Imaging",
                                }
                            ]
                        }
                    ],
                    "code": {"text": f"AI Probability: {finding}"},
                    "subject": {"reference": patient_ref},
                    "effectiveDateTime": study.created_at.isoformat() if study.created_at else now_iso,
                    "valueQuantity": {
                        "value": round(float(score), 2),
                        "unit": "%",
                        "system": "http://unitsofmeasure.org",
                        "code": "%",
                    },
                },
            }
        )

    entries: list[dict[str, Any]] = []

    if study.patient:
        entries.append(
            {
                "fullUrl": f"urn:uuid:patient-{study.patient.mrn}",
                "resource": {
                    "resourceType": "Patient",
                    "id": study.patient.mrn,
                    "identifier": [{"system": "urn:medvision:mrn", "value": study.patient.mrn}],
                    "name": [{"text": study.patient.full_name}],
                    "gender": (study.patient.sex or "unknown").lower(),
                },
            }
        )

    entries.append(
        {
            "fullUrl": f"urn:uuid:imaging-{study.study_uid}",
            "resource": {
                "resourceType": "ImagingStudy",
                "id": study.study_uid,
                "status": "available",
                "subject": {"reference": patient_ref},
                "started": study.created_at.isoformat() if study.created_at else now_iso,
                "modality": [
                    {
                        "system": "http://dicom.nema.org/resources/ontology/DCM",
                        "code": modality_code,
                        "display": modality_display,
                    }
                ],
                "description": f"{modality_display} ({study.original_filename})",
            },
        }
    )

    entries.extend(observations)

    entries.append(
        {
            "fullUrl": f"urn:uuid:report-{study.study_uid}",
            "resource": {
                "resourceType": "DiagnosticReport",
                "id": f"dr-{study.study_uid}",
                "status": "final" if study.review_status == "confirmed" else "preliminary",
                "category": [
                    {
                        "coding": [
                            {
                                "system": "http://terminology.hl7.org/CodeSystem/v2-0074",
                                "code": "RAD",
                                "display": "Radiology",
                            }
                        ]
                    }
                ],
                "code": {"text": f"MedVision AI {modality_display} Analysis ({study.model_name})"},
                "subject": {"reference": patient_ref},
                "issued": now_iso,
                "performer": [{"display": hospital_name}],
                "imagingStudy": [{"reference": f"ImagingStudy/{study.study_uid}"}],
                "result": [
                    {"reference": f"Observation/obs-{study.study_uid}-{i}"}
                    for i in range(1, len(observations) + 1)
                ],
                "conclusion": (
                    f"{study.primary_prediction} ({study.confidence_score:.1f}%, {study.risk_level} risk, "
                    f"uncertainty ±{study.uncertainty_score:.1f}%, XAI={study.cam_method.upper()}). "
                    f"{study.clinician_notes or study.clinical_summary or ''}"
                ).strip(),
            },
        }
    )

    return {
        "resourceType": "Bundle",
        "id": f"bundle-{study.study_uid}",
        "type": "collection",
        "timestamp": now_iso,
        "entry": entries,
    }

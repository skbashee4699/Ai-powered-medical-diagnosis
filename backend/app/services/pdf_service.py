from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    HRFlowable,
    Image as RLImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.models import DiagnosisStudy

# Pure White & Light Sky-Blue Hospital Theme
SKY_PRIMARY = colors.HexColor("#0284C7")
SKY_DARK = colors.HexColor("#0C4A6E")
SKY_LIGHT = colors.HexColor("#E0F2FE")
SKY_SOFT = colors.HexColor("#F0F9FF")
BORDER_BLUE = colors.HexColor("#BAE6FD")
MUTED_TEXT = colors.HexColor("#475569")

RISK_COLORS = {
    "High": colors.HexColor("#DC2626"),
    "Moderate": colors.HexColor("#D97706"),
    "Low": colors.HexColor("#0284C7"),
}


def _prob_bar(pct: float, bar_color: colors.Color) -> Table:
    total_w = 5.2 * cm
    filled_w = max(0.05 * cm, total_w * min(max(pct / 100.0, 0.0), 1.0))
    remain_w = max(0.01 * cm, total_w - filled_w)
    bar = Table([["", ""]], colWidths=[filled_w, remain_w], rowHeights=[0.28 * cm])
    bar.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), bar_color),
                ("BACKGROUND", (1, 0), (1, 0), SKY_LIGHT),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )
    return bar


def generate_study_pdf(
    study: DiagnosisStudy,
    output_path: Path,
    hospital_name: str = "MedVision Medical Center",
) -> Path:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=A4,
        leftMargin=1.5 * cm,
        rightMargin=1.5 * cm,
        topMargin=1.4 * cm,
        bottomMargin=1.4 * cm,
        title=f"{hospital_name} - Report {study.study_uid}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "TitleStyle",
        parent=styles["Heading1"],
        fontSize=18,
        textColor=SKY_DARK,
        spaceAfter=2,
        leading=22,
    )
    subtitle_style = ParagraphStyle(
        "SubtitleStyle",
        parent=styles["Normal"],
        fontSize=9,
        textColor=MUTED_TEXT,
    )
    section_style = ParagraphStyle(
        "SectionStyle",
        parent=styles["Heading2"],
        fontSize=11,
        textColor=SKY_PRIMARY,
        spaceBefore=11,
        spaceAfter=5,
    )
    body_style = ParagraphStyle(
        "BodyStyle",
        parent=styles["Normal"],
        fontSize=9,
        textColor=SKY_DARK,
        leading=13.5,
    )
    disclaimer_style = ParagraphStyle(
        "DisclaimerStyle",
        parent=styles["Normal"],
        fontSize=7.8,
        textColor=colors.HexColor("#64748B"),
        leading=10.5,
    )

    story = []
    modality_label = "Brain MRI" if study.modality == "brain_mri" else "Chest X-Ray"
    triage_label = "STAT / EMERGENT" if study.triage_priority == 3 else "URGENT" if study.triage_priority == 2 else "ROUTINE"

    # White & Light Blue Header Card
    header_table = Table(
        [
            [
                Paragraph(
                    f"<b>{hospital_name}</b><br/><font size='10' color='#0284C7'>AI Radiology Diagnostic Report — {modality_label}</font>",
                    title_style,
                ),
                Paragraph(
                    f"<b>Study UID:</b> {study.study_uid}<br/>"
                    f"<b>Triage:</b> {triage_label}<br/>"
                    f"<b>Generated:</b> {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
                    ParagraphStyle("RightMeta", parent=subtitle_style, alignment=2),
                ),
            ]
        ],
        colWidths=[11.4 * cm, 6.6 * cm],
    )
    header_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SKY_SOFT),
                ("BOX", (0, 0), (-1, -1), 0.8, BORDER_BLUE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
            ]
        )
    )
    story.append(header_table)
    story.append(Spacer(1, 10))

    # Patient & Study Info Grid
    patient_name = study.patient.full_name if study.patient else "Anonymous / Unassigned"
    patient_mrn = study.patient.mrn if study.patient else "N/A"
    patient_demo = f"{study.patient.age or '—'} yrs / {study.patient.sex or '—'}" if study.patient else "—"
    clinician_name = study.clinician.full_name if study.clinician else "Attending Clinician"
    created_str = study.created_at.strftime("%Y-%m-%d %H:%M UTC") if study.created_at else "—"

    meta_rows = [
        ["Patient Name", patient_name, "MRN", patient_mrn],
        ["Age / Sex", patient_demo, "Study Date", created_str],
        ["AI Model", study.model_name, "XAI Method", study.cam_method.upper()],
        ["Image Quality", f"{study.image_quality_label} ({study.image_quality_score:.0f}/100)", "Uncertainty", f"±{study.uncertainty_score:.1f}%"],
        ["Reviewing Doctor", clinician_name, "Review Status", study.review_status.upper()],
    ]
    meta_table = Table(meta_rows, colWidths=[3.3 * cm, 5.7 * cm, 3.2 * cm, 5.8 * cm])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), SKY_LIGHT),
                ("BACKGROUND", (2, 0), (2, -1), SKY_LIGHT),
                ("TEXTCOLOR", (0, 0), (0, -1), SKY_DARK),
                ("TEXTCOLOR", (2, 0), (2, -1), SKY_DARK),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.4),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_BLUE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 9))

    # Finding Highlight Banner
    risk_color = RISK_COLORS.get(study.risk_level, SKY_PRIMARY)
    banner_table = Table(
        [
            [
                Paragraph(
                    f"<font color='#FFFFFF'><b>PRIMARY FINDING:</b> {study.primary_prediction}</font>",
                    ParagraphStyle("B1", parent=body_style, fontSize=11, textColor=colors.white),
                ),
                Paragraph(
                    f"<font color='#FFFFFF'><b>{study.confidence_score:.1f}%</b>  |  {study.risk_level.upper()} RISK</font>",
                    ParagraphStyle("B2", parent=body_style, fontSize=10, alignment=2, textColor=colors.white),
                ),
            ]
        ],
        colWidths=[11.4 * cm, 6.6 * cm],
    )
    banner_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), risk_color),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(banner_table)

    if study.needs_mandatory_review:
        story.append(Spacer(1, 5))
        story.append(
            Paragraph(
                "<b>⚠ Mandatory Human Review Flagged:</b> This study meets safety criteria (emergent finding, "
                "borderline confidence, elevated uncertainty, or suboptimal image quality). Specialist verification required.",
                ParagraphStyle("Warn", parent=body_style, fontSize=8.4, textColor=colors.HexColor("#9A3412"), backColor=colors.HexColor("#FFF7ED"), borderPadding=6),
            )
        )

    # Side-by-side Scan & Explainability Map
    story.append(Paragraph(f"Diagnostic Scan & {study.cam_method.upper()} Explainability Overlay", section_style))
    img_cells, captions = [], []
    for label, raw_path in [
        (f"Preprocessed {modality_label}", study.image_path),
        (f"{study.cam_method.upper()} Attention ({study.target_finding})", study.overlay_path),
    ]:
        p = Path(raw_path) if raw_path else None
        if p and p.exists():
            img_cells.append(RLImage(str(p), width=8.2 * cm, height=7.8 * cm, kind="proportional"))
        else:
            img_cells.append(Paragraph("Image unavailable", body_style))
        captions.append(Paragraph(f"<i>{label}</i>", ParagraphStyle("Cap", parent=subtitle_style, alignment=1)))

    img_table = Table([img_cells, captions], colWidths=[9.0 * cm, 9.0 * cm])
    img_table.setStyle(
        TableStyle(
            [
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("BOX", (0, 0), (0, 0), 0.7, BORDER_BLUE),
                ("BOX", (1, 0), (1, 0), 0.7, BORDER_BLUE),
                ("TOPPADDING", (0, 0), (-1, 0), 4),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 4),
            ]
        )
    )
    story.append(img_table)

    # Clinical Summary & Notes
    story.append(Paragraph("Clinical Interpretation Summary", section_style))
    story.append(Paragraph(study.clinical_summary or "No summary generated.", body_style))
    if study.clinician_notes:
        story.append(Spacer(1, 5))
        story.append(Paragraph(f"<b>Attending Doctor Notes:</b> {study.clinician_notes}", body_style))

    # Probability Table
    story.append(Paragraph("Pathology Probability Breakdown", section_style))
    prob_items = sorted((study.probabilities or {}).items(), key=lambda kv: kv[1], reverse=True)[:10]
    prob_rows = [["Finding", "Probability", "Confidence Bar"]]
    for name, score in prob_items:
        bar_col = RISK_COLORS["High"] if score >= 68 else RISK_COLORS["Moderate"] if score >= 42 else SKY_PRIMARY
        prob_rows.append([name, f"{score:.2f}%", _prob_bar(score, bar_col)])

    prob_table = Table(prob_rows, colWidths=[7.8 * cm, 3.4 * cm, 6.8 * cm])
    prob_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), SKY_DARK),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.4),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SKY_SOFT]),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER_BLUE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(prob_table)

    if study.dicom_metadata:
        story.append(Paragraph("DICOM Study Header Metadata", section_style))
        tag_items = list(study.dicom_metadata.items())[:12]
        tag_rows = []
        for i in range(0, len(tag_items), 2):
            k1, v1 = tag_items[i]
            k2, v2 = tag_items[i + 1] if i + 1 < len(tag_items) else ("", "")
            tag_rows.append([k1.replace("_", " ").title(), str(v1), k2.replace("_", " ").title() if k2 else "", str(v2)])
        dicom_table = Table(tag_rows, colWidths=[3.8 * cm, 5.2 * cm, 3.8 * cm, 5.2 * cm])
        dicom_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (0, -1), SKY_LIGHT),
                    ("BACKGROUND", (2, 0), (2, -1), SKY_LIGHT),
                    ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                    ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.7),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER_BLUE),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
        story.append(dicom_table)

    story.append(Spacer(1, 12))
    story.append(HRFlowable(width="100%", thickness=0.8, color=BORDER_BLUE, spaceAfter=5))
    story.append(
        Paragraph(
            "<b>Clinical Decision Support Disclaimer:</b> Generated by MedVision AI for clinical decision-support, "
            "research, and educational evaluation. This report is NOT a standalone medical diagnosis. All AI findings, "
            "heatmaps, and uncertainty metrics must be independently reviewed by a licensed physician or radiologist.",
            disclaimer_style,
        )
    )

    doc.build(story)
    return output_path

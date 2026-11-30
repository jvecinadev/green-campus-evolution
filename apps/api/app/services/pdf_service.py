from datetime import datetime
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas

from app.core.config import MANILA_TZ, settings

PLACEMENT_LABELS = {
    1: "1st Place — Champion",
    2: "2nd Place — First Runner-Up",
    3: "3rd Place — Second Runner-Up",
}


def generate_certificate_pdf(
    *,
    certificate_no: str,
    section_name: str,
    grade_level: int,
    school_year: str,
    period_label: str,
    placement: int,
    total_points: int,
    ranking_basis: str,
    garden_stage: str,
    participating_learners: int,
    verified_logs_count: int,
    revision: int,
    school_name: str = "Green Campus Evolution National High School",
    signatory_1_name: str = "Eco-Club Adviser",
    signatory_1_title: str = "YES-O / Eco-Tracker Coordinator",
    signatory_2_name: str = "School Principal",
    signatory_2_title: str = "Principal IV",
) -> Path:
    """
    FR-CERT-05, FR-CERT-06:
    Generates an A4 Landscape PDF certificate and returns its relative storage path.
    """
    cert_dir = settings.STORAGE_DIR / "certificates"
    cert_dir.mkdir(parents=True, exist_ok=True)

    safe_cert_no = "".join(
        c if c.isalnum() or c in ("-", "_") else "_" for c in certificate_no
    )
    filename = f"{safe_cert_no}.pdf"
    full_path = cert_dir / filename

    width, height = landscape(A4)
    c = canvas.Canvas(str(full_path), pagesize=(width, height))
    c.setTitle(f"Certificate of Eco-Excellence - {section_name} ({period_label})")

    # Background tint
    c.setFillColor(colors.HexColor("#F4FBF7"))
    c.rect(0, 0, width, height, fill=1, stroke=0)

    # Outer & inner decorative borders
    c.setStrokeColor(colors.HexColor("#1B5E20"))
    c.setLineWidth(4)
    c.rect(24, 24, width - 48, height - 48, fill=0, stroke=1)

    c.setStrokeColor(colors.HexColor("#66BB6A"))
    c.setLineWidth(1.5)
    c.rect(32, 32, width - 64, height - 64, fill=0, stroke=1)

    # Top institution header
    c.setFillColor(colors.HexColor("#1B5E20"))
    c.setFont("Helvetica-Bold", 16)
    c.drawCentredString(width / 2, height - 75, school_name.upper())

    c.setFillColor(colors.HexColor("#2E7D32"))
    c.setFont("Helvetica", 11)
    c.drawCentredString(
        width / 2,
        height - 95,
        "GREEN CAMPUS EVOLUTION — SCHOOL SUSTAINABILITY & ECO-TRACKER PROGRAM",
    )

    # Main Certificate Title
    c.setFillColor(colors.HexColor("#1B5E20"))
    c.setFont("Times-BoldItalic", 34)
    c.drawCentredString(width / 2, height - 150, "Certificate of Eco-Excellence")

    # Placement Badge
    placement_text = PLACEMENT_LABELS.get(placement, f"Top {placement} Eco-Section")
    c.setFillColor(colors.HexColor("#E8F5E9"))
    c.setStrokeColor(colors.HexColor("#2E7D32"))
    c.setLineWidth(1)
    badge_w, badge_h = 280, 28
    c.roundRect(
        (width - badge_w) / 2,
        height - 192,
        badge_w,
        badge_h,
        8,
        fill=1,
        stroke=1,
    )
    c.setFillColor(colors.HexColor("#1B5E20"))
    c.setFont("Helvetica-Bold", 13)
    c.drawCentredString(width / 2, height - 183, placement_text.upper())

    # Presentation Line
    c.setFillColor(colors.HexColor("#37474F"))
    c.setFont("Helvetica", 13)
    c.drawCentredString(
        width / 2, height - 225, "This certificate is proudly presented to"
    )

    # Recipient Section Name
    c.setFillColor(colors.HexColor("#0D3B10"))
    c.setFont("Helvetica-Bold", 28)
    c.drawCentredString(
        width / 2, height - 265, f"Grade {grade_level} — {section_name}"
    )

    c.setFillColor(colors.HexColor("#455A64"))
    c.setFont("Helvetica-Oblique", 12)
    c.drawCentredString(width / 2, height - 285, f"School Year {school_year}")

    # Citation Body
    basis_label = (
        "per-learner average eco-points"
        if ranking_basis == "PER_LEARNER"
        else "total verified eco-points"
    )
    c.setFillColor(colors.HexColor("#263238"))
    c.setFont("Helvetica", 13)
    c.drawCentredString(
        width / 2,
        height - 320,
        f"In recognition of outstanding environmental stewardship during the month of {period_label},",
    )
    c.drawCentredString(
        width / 2,
        height - 340,
        f"earning {total_points:,} verified points ({basis_label}) across {verified_logs_count} verified eco-actions",
    )
    c.drawCentredString(
        width / 2,
        height - 360,
        f"with {participating_learners} active learner(s) and achieving the '{garden_stage.replace('_', ' ')}' virtual garden stage.",
    )

    # Signatories
    sig_y = 115
    left_x = width * 0.28
    right_x = width * 0.72

    c.setStrokeColor(colors.HexColor("#546E7A"))
    c.setLineWidth(1)
    c.line(left_x - 100, sig_y, left_x + 100, sig_y)
    c.line(right_x - 100, sig_y, right_x + 100, sig_y)

    c.setFillColor(colors.HexColor("#1B5E20"))
    c.setFont("Helvetica-Bold", 12)
    c.drawCentredString(left_x, sig_y - 16, signatory_1_name)
    c.drawCentredString(right_x, sig_y - 16, signatory_2_name)

    c.setFillColor(colors.HexColor("#546E7A"))
    c.setFont("Helvetica", 10)
    c.drawCentredString(left_x, sig_y - 30, signatory_1_title)
    c.drawCentredString(right_x, sig_y - 30, signatory_2_title)

    # Footer Metadata (FR-CERT-06)
    issued_str = datetime.now(MANILA_TZ).strftime("%Y-%m-%d %H:%M PHT")
    c.setFillColor(colors.HexColor("#607D8B"))
    c.setFont("Helvetica", 9)
    c.drawString(
        48,
        46,
        f"Certificate No: {certificate_no}   |   Revision: R{revision}",
    )
    c.drawRightString(
        width - 48,
        46,
        f"Issued: {issued_str} (Asia/Manila)",
    )

    c.showPage()
    c.save()

    return Path("certificates") / filename
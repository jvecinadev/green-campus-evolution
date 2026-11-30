# apps/api/app/services/pdf_service.py
from __future__ import annotations

import io
from datetime import date, datetime
from decimal import Decimal
from typing import Union

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas


def render_certificate_pdf(
    *,
    certificate_no: str,
    section_name: str,
    grade_level: int,
    school_year: str,
    period_month: date,
    placement: int,
    total_points: Union[int, float, Decimal],
    ranking_basis: str,
    revision: int,
    issued_at: datetime,
) -> bytes:
    """
    Generates an A4 landscape Certificate of Eco-Excellence PDF in memory using ReportLab
    in accordance with SRS Section 4.6 (FR-CERT-05, FR-CERT-06) and Section 5.7.
    """
    buffer = io.BytesIO()
    page_width, page_height = landscape(A4)
    c = canvas.Canvas(buffer, pagesize=(page_width, page_height))

    c.setTitle(f"Green Campus Evolution - Certificate {certificate_no}")
    c.setAuthor("Green Campus Evolution System")
    c.setSubject(f"Monthly Eco-Excellence Award ({period_month.strftime('%B %Y')})")

    # 1. Background & Decorative Borders
    c.setFillColor(colors.HexColor("#F4FBF7"))
    c.rect(0, 0, page_width, page_height, fill=1, stroke=0)

    margin = 28
    c.setStrokeColor(colors.HexColor("#1B5E20"))
    c.setLineWidth(4)
    c.rect(
        margin,
        margin,
        page_width - (2 * margin),
        page_height - (2 * margin),
        fill=0,
        stroke=1,
    )

    inner_margin = 36
    c.setStrokeColor(colors.HexColor("#66BB6A"))
    c.setLineWidth(1.5)
    c.rect(
        inner_margin,
        inner_margin,
        page_width - (2 * inner_margin),
        page_height - (2 * inner_margin),
        fill=0,
        stroke=1,
    )

    center_x = page_width / 2.0

    # 2. Header
    c.setFillColor(colors.HexColor("#1B5E20"))
    c.setFont("Helvetica-Bold", 16)
    c.drawCentredString(center_x, page_height - 85, "GREEN CAMPUS EVOLUTION")

    c.setFillColor(colors.HexColor("#2E7D32"))
    c.setFont("Helvetica-Bold", 30)
    c.drawCentredString(
        center_x, page_height - 130, "CERTIFICATE OF ECO-EXCELLENCE"
    )

    # 3. Placement Label
    ordinal_map = {1: "1ST PLACE", 2: "2ND PLACE", 3: "3RD PLACE"}
    placement_label = ordinal_map.get(placement, f"TOP {placement} PLACEMENT")

    c.setFillColor(colors.HexColor("#E65100"))
    c.setFont("Helvetica-Bold", 18)
    c.drawCentredString(
        center_x,
        page_height - 170,
        f"{placement_label} — {period_month.strftime('%B %Y').upper()}",
    )

    # 4. Recipient Section
    c.setFillColor(colors.HexColor("#37474F"))
    c.setFont("Helvetica", 14)
    c.drawCentredString(
        center_x,
        page_height - 210,
        "This certificate is proudly presented to the learners and officers of",
    )

    c.setFillColor(colors.HexColor("#1B5E20"))
    c.setFont("Helvetica-Bold", 26)
    c.drawCentredString(
        center_x,
        page_height - 250,
        f"Grade {grade_level} — {section_name}",
    )

    c.setFillColor(colors.HexColor("#455A64"))
    c.setFont("Helvetica-Oblique", 13)
    c.drawCentredString(
        center_x,
        page_height - 275,
        f"School Year {school_year}",
    )

    # 5. Achievement Details
    basis_label = (
        "Normalized Points per Active Learner"
        if ranking_basis == "PER_LEARNER"
        else "Total Verified Eco-Points"
    )
    points_formatted = (
        f"{float(total_points):,.2f}"
        if ranking_basis == "PER_LEARNER"
        else f"{int(Decimal(str(total_points))):,}"
    )

    c.setFillColor(colors.HexColor("#263238"))
    c.setFont("Helvetica", 13)
    c.drawCentredString(
        center_x,
        page_height - 315,
        f"In recognition of outstanding environmental stewardship with {points_formatted} ({basis_label})",
    )
    c.drawCentredString(
        center_x,
        page_height - 335,
        "recorded and verified through the Green Campus Evolution platform.",
    )

    # 6. Signatures & Metadata Footer
    sig_y = 115
    left_sig_x = page_width * 0.28
    right_sig_x = page_width * 0.72

    c.setStrokeColor(colors.HexColor("#455A64"))
    c.setLineWidth(1)
    c.line(left_sig_x - 90, sig_y, left_sig_x + 90, sig_y)
    c.line(right_sig_x - 90, sig_y, right_sig_x + 90, sig_y)

    c.setFillColor(colors.HexColor("#263238"))
    c.setFont("Helvetica-Bold", 11)
    c.drawCentredString(left_sig_x, sig_y - 16, "YES-O / Eco-Club Adviser")
    c.drawCentredString(right_sig_x, sig_y - 16, "School Principal")

    # Footer Certificate Number & Revision
    c.setFillColor(colors.HexColor("#546E7A"))
    c.setFont("Helvetica", 9)
    c.drawString(
        inner_margin + 12,
        inner_margin + 12,
        f"Certificate No: {certificate_no}   |   Revision: R{revision}",
    )
    c.drawRightString(
        page_width - inner_margin - 12,
        inner_margin + 12,
        f"Issued: {issued_at.strftime('%Y-%m-%d %H:%M UTC')}",
    )

    c.showPage()
    c.save()
    return buffer.getvalue()


generate_certificate_pdf = render_certificate_pdf
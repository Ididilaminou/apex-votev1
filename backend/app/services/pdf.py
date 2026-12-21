import hashlib
from datetime import datetime, timedelta, timezone
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

WAT = timezone(timedelta(hours=1))  # heure du Cameroun
BLUE = colors.HexColor("#143456")


def _fmt(dt: datetime) -> str:
    return dt.astimezone(WAT).strftime("%d/%m/%Y à %Hh%M")


def _table(rows, widths, header=False):
    t = Table(rows, colWidths=widths)
    style = [
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#B8C5D1")),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]
    if header:
        style += [("BACKGROUND", (0, 0), (-1, 0), BLUE), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white)]
    else:
        style += [("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#EAF0F6"))]
    t.setStyle(TableStyle(style))
    return t


def build_pv(election, comite_nom: str, part, report, audit_hash: str) -> tuple[bytes, str]:
    styles = getSampleStyleSheet()
    title = ParagraphStyle("t", parent=styles["Title"], fontSize=16, textColor=BLUE)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], fontSize=12, textColor=BLUE)
    small = ParagraphStyle("s", parent=styles["BodyText"], fontSize=8, leading=10)
    mode = "Présentiel" if election.mode_vote == "presentiel" else "À distance"

    story = [
        Paragraph("PROCÈS-VERBAL DE DÉPOUILLEMENT", title),
        Paragraph(escape(election.nom), styles["Heading2"]),
        Spacer(1, 8),
        _table(
            [
                ["Comité organisateur", comite_nom],
                ["Mode de vote", mode],
                ["Ouverture du scrutin", _fmt(election.ouverture)],
                ["Clôture du scrutin", _fmt(election.fermeture)],
                ["Électeurs éligibles", str(part.eligibles)],
                ["Votants", str(part.votants)],
                ["Taux de participation", f"{part.taux} %"],
                ["Bulletins enregistrés", str(report.bulletins)],
                ["Votes blancs", str(report.blancs)],
                ["Suffrages exprimés", str(report.exprimes)],
            ],
            [6 * cm, 11 * cm],
        ),
        Spacer(1, 12),
        Paragraph("Résultats", h2),
    ]
    rows = [["Choix", "Voix", "Pourcentage"]]
    rows += [[r.libelle, str(r.voix), f"{r.pourcentage} %"] for r in report.resultats]
    story.append(_table(rows, [10 * cm, 3 * cm, 4 * cm], header=True))
    story.append(Spacer(1, 10))

    if report.egalite_en_tete:
        story.append(Paragraph(
            "<b>Attention : égalité en tête.</b> La procédure de départage prévue par le "
            "règlement électoral doit être appliquée.", styles["BodyText"]))
    if report.integrite_ok:
        story.append(Paragraph("Contrôle d'intégrité : <b>conforme</b> (droits de vote utilisés = bulletins, "
                               "empreintes des bulletins valides).", styles["BodyText"]))
    else:
        story.append(Paragraph("Contrôle d'intégrité : <b>ANOMALIES DÉTECTÉES</b> - "
                               + escape("; ".join(report.anomalies)), styles["BodyText"]))

    empreinte = hashlib.sha256(report.model_dump_json().encode()).hexdigest()
    story += [
        Spacer(1, 8),
        Paragraph(f"Empreinte des résultats (SHA-256) : {empreinte}", small),
        Paragraph(f"Dernière empreinte du journal d'audit : {audit_hash}", small),
        Paragraph(f"Document généré le {_fmt(datetime.now(timezone.utc))}", small),
        Spacer(1, 30),
        Paragraph("Validations et signatures", h2),
    ]
    sig = Table(
        [["Président du comité", "Secrétaire", "Représentant de l'administration"], ["", "", ""]],
        colWidths=[5.7 * cm] * 3, rowHeights=[0.8 * cm, 2.5 * cm],
    )
    sig.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (0, 0), (-1, 0), "CENTER"),
    ]))
    story.append(sig)

    buf = BytesIO()
    SimpleDocTemplate(
        buf, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm,
        topMargin=2 * cm, bottomMargin=2 * cm, title=f"PV - {election.nom}",
    ).build(story)
    return buf.getvalue(), empreinte
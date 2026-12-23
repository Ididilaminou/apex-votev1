import asyncio
import csv
import io
import secrets
import unicodedata

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from openpyxl import Workbook, load_workbook
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import Actor, staff_roles
from app.core.database import get_db
from app.core.security import hash_password
from app.models.student import Student
from app.services.audit import log_action

router = APIRouter(prefix="/students", tags=["Gestion des étudiants"])

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"
FIELDS = ["matricule", "nom", "prenom", "classe", "filiere", "email", "telephone"]
MAX_ROWS = 3000
MAX_SIZE = 5 * 1024 * 1024


def _norm(text) -> str:
    s = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode()
    return s.strip().lower()


def _cell(v):
    if v is None or v == "":
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip() or None


def _read_rows(filename: str, content: bytes) -> list[dict]:
    name = (filename or "").lower()
    if name.endswith(".xlsx"):
        ws = load_workbook(io.BytesIO(content), read_only=True, data_only=True).active
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
    elif name.endswith(".csv"):
        text = content.decode("utf-8-sig", errors="replace")
        delimiter = ";" if text.split("\n", 1)[0].count(";") > text.split("\n", 1)[0].count(",") else ","
        rows = list(csv.reader(io.StringIO(text), delimiter=delimiter))
    else:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Format accepté : .xlsx ou .csv")
    if not rows:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Fichier vide")

    header = [_norm(h) for h in rows[0]]
    missing = [c for c in ("matricule", "nom", "prenom") if c not in header]
    if missing:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Colonnes manquantes : {', '.join(missing)}")
    idx = {c: header.index(c) for c in FIELDS if c in header}

    records = []
    for n, row in enumerate(rows[1:], start=2):
        if not any(c not in (None, "") for c in row):
            continue
        rec = {"_ligne": n}
        for col, i in idx.items():
            rec[col] = _cell(row[i]) if i < len(row) else None
        records.append(rec)
    if len(records) > MAX_ROWS:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"Maximum {MAX_ROWS} lignes par import")
    return records


def _temp_password() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(10))


@router.get("/import/modele")
async def import_template(_: Actor = Depends(staff_roles("admin"))):
    wb = Workbook()
    ws = wb.active
    ws.title = "Etudiants"
    ws.append(FIELDS)
    ws.append(["24A0001", "MBARGA", "Amina", "BA1 A", "Informatique", "amina.mbarga@iai.cm", ""])
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="modele_etudiants.xlsx"'},
    )


@router.post("/import")
async def import_students(
    file: UploadFile,
    actor: Actor = Depends(staff_roles("admin")),
    db: AsyncSession = Depends(get_db),
):
    content = await file.read(MAX_SIZE + 1)
    if len(content) > MAX_SIZE:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Fichier trop lourd (5 Mo max)")
    records = await asyncio.to_thread(_read_rows, file.filename, content)

    errors: list[tuple] = []
    candidates: list[dict] = []
    seen: set[str] = set()
    for r in records:
        mat = r.get("matricule")
        problem = None
        if not mat or not r.get("nom") or not r.get("prenom"):
            problem = "matricule, nom et prénom sont obligatoires"
        elif len(mat) > 30:
            problem = "matricule trop long (30 caractères max)"
        elif r.get("email") and "@" not in r["email"]:
            problem = "email invalide"
        elif mat in seen:
            problem = "matricule en double dans le fichier"
        if problem:
            errors.append((r["_ligne"], mat or "", problem))
            continue
        seen.add(mat)
        candidates.append(r)

    existing = set()
    if candidates:
        existing = set((await db.execute(
            select(Student.matricule).where(Student.matricule.in_([c["matricule"] for c in candidates]))
        )).scalars())
    valid = []
    for r in candidates:
        if r["matricule"] in existing:
            errors.append((r["_ligne"], r["matricule"], "matricule déjà enregistré"))
        else:
            valid.append(r)

    passwords = [_temp_password() for _ in valid]
    hashes = await asyncio.to_thread(lambda: [hash_password(p) for p in passwords])
    for r, h in zip(valid, hashes):
        db.add(Student(
            matricule=r["matricule"], nom=r["nom"], prenom=r["prenom"],
            classe=r.get("classe"), filiere=r.get("filiere"),
            email=r.get("email"), telephone=r.get("telephone"), password_hash=h,
        ))
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Conflit de matricules, réessayez l'import")
    await log_action(db, actor.id, "etudiants.importes", {
        "fichier": file.filename, "importes": len(valid), "rejetes": len(errors),
    })
    await db.commit()

    wb = Workbook()
    ws = wb.active
    ws.title = "Identifiants"
    ws.append(["matricule", "nom", "prenom", "classe", "mot_de_passe_temporaire"])
    for r, p in zip(valid, passwords):
        ws.append([r["matricule"], r["nom"], r["prenom"], r.get("classe") or "", p])
    we = wb.create_sheet("Erreurs")
    we.append(["ligne", "matricule", "motif"])
    for e in sorted(errors):
        we.append(list(e))
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": 'attachment; filename="import_etudiants.xlsx"',
            "X-Importes": str(len(valid)),
            "X-Rejetes": str(len(errors)),
        },
    )
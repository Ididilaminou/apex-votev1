
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import hash_password
from app.deps import require_roles
from app.models.student import Student
from app.schemas.student import (
    StudentCreate,
    StudentResponse,
    StudentUpdate,
)


router = APIRouter(
    prefix="/students",
    tags=["Gestion des étudiants"],
    dependencies=[Depends(require_roles("admin"))],
)


@router.post(
    "",
    response_model=StudentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_student(
    data: StudentCreate,
    db: AsyncSession = Depends(get_db),
):
    student = Student(
        matricule=data.matricule.strip(),
        nom=data.nom.strip(),
        prenom=data.prenom.strip(),
        classe=data.classe,
        filiere=data.filiere,
        email=str(data.email).lower() if data.email else None,
        telephone=data.telephone,
        password_hash=hash_password(data.password),
        actif=True,
    )

    db.add(student)

    try:
        await db.commit()
        await db.refresh(student)
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Ce matricule existe déjà.",
        )

    return student


@router.get("", response_model=list[StudentResponse])
async def list_students(
    q: str | None = Query(default=None, max_length=100),
    classe: str | None = Query(default=None, max_length=50),
    filiere: str | None = Query(default=None, max_length=100),
    actif: bool | None = None,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    statement = select(Student)

    if q and q.strip():
        search = f"%{q.strip()}%"
        statement = statement.where(
            or_(
                Student.matricule.ilike(search),
                Student.nom.ilike(search),
                Student.prenom.ilike(search),
            )
        )

    if classe:
        statement = statement.where(Student.classe == classe)

    if filiere:
        statement = statement.where(Student.filiere == filiere)

    if actif is not None:
        statement = statement.where(Student.actif.is_(actif))

    statement = (
        statement
        .order_by(Student.nom, Student.prenom)
        .offset(skip)
        .limit(limit)
    )

    result = await db.execute(statement)
    return result.scalars().all()


@router.get("/{student_id}", response_model=StudentResponse)
async def get_student(
    student_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Student).where(Student.id == student_id)
    )

    student = result.scalar_one_or_none()

    if student is None:
        raise HTTPException(
            status_code=404,
            detail="Étudiant introuvable.",
        )

    return student


@router.patch("/{student_id}", response_model=StudentResponse)
async def update_student(
    student_id: UUID,
    data: StudentUpdate,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Student).where(Student.id == student_id)
    )

    student = result.scalar_one_or_none()

    if student is None:
        raise HTTPException(
            status_code=404,
            detail="Étudiant introuvable.",
        )

    changes = data.model_dump(exclude_unset=True)

    if not changes:
        raise HTTPException(
            status_code=400,
            detail="Aucune modification fournie.",
        )

    if any(
        field in changes and changes[field] is None
        for field in ("nom", "prenom")
    ):
        raise HTTPException(
            status_code=422,
            detail="Le nom et le prénom ne peuvent pas être vides.",
        )

    if "email" in changes and changes["email"] is not None:
        changes["email"] = str(changes["email"]).lower()

    password = changes.pop("password", None)
    if password:
        student.password_hash = hash_password(password)

    for field, value in changes.items():
        setattr(student, field, value)

    await db.commit()
    await db.refresh(student)

    return student

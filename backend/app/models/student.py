
import uuid

from sqlalchemy import Boolean, String, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Student(Base):
    __tablename__ = "students"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )

    matricule: Mapped[str] = mapped_column(
        String(30),
        unique=True,
        index=True,
        nullable=False,
    )

    nom: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    prenom: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    classe: Mapped[str | None] = mapped_column(
        String(50),
        index=True,
    )

    filiere: Mapped[str | None] = mapped_column(
        String(100),
    )

    email: Mapped[str | None] = mapped_column(
        String(150),
    )

    telephone: Mapped[str | None] = mapped_column(
        String(30),
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    actif: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("TRUE"),
        nullable=False,
    )

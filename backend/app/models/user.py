
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    String,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    __table_args__ = (
        CheckConstraint(
            "role IN ('admin', 'comite', 'auditeur')",
            name="ck_user_role",
        ),
        CheckConstraint(
            "(role = 'comite' AND committee_id IS NOT NULL) "
            "OR (role IN ('admin', 'auditeur') AND committee_id IS NULL)",
            name="ck_user_committee_role",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )

    email: Mapped[str] = mapped_column(
        String(150),
        unique=True,
        index=True,
        nullable=False,
    )

    nom: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    role: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    committee_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("committees.id"),
        nullable=True,
    )

    permission: Mapped[str | None] = mapped_column(
        String(50),
    )

    actif: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("TRUE"),
        nullable=False,
    )


import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Election(Base):
    __tablename__ = "elections"

    __table_args__ = (
        CheckConstraint(
            "fermeture > ouverture",
            name="ck_election_dates",
        ),
        CheckConstraint(
            "type IN ('liste','individuel','referendum')",
            name="ck_election_type",
        ),
        CheckConstraint(
            "statut IN ('brouillon','ouverte','close','depouillee','publiee')",
            name="ck_election_statut",
        ),
        CheckConstraint(
            "mode_vote IN ('presentiel','distance')",
            name="ck_election_mode_vote",
        ),
        CheckConstraint(
            "max_choix > 0",
            name="ck_election_max_choix",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )

    nom: Mapped[str] = mapped_column(
        String(200),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(Text)

    type: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )

    committee_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("committees.id"),
        nullable=False,
    )

    ouverture: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    fermeture: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )

    classe_cible: Mapped[str | None] = mapped_column(
        String(50),
    )

    max_choix: Mapped[int] = mapped_column(
        Integer,
        default=1,
        server_default=text("1"),
        nullable=False,
    )

    vote_blanc: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("FALSE"),
        nullable=False,
    )

    mode_vote: Mapped[str] = mapped_column(
        String(20),
        default="presentiel",
        server_default=text("'presentiel'"),
        nullable=False,
    )

    statut: Mapped[str] = mapped_column(
        String(20),
        default="brouillon",
        server_default=text("'brouillon'"),
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

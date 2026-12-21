
import uuid

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Candidate(Base):
    __tablename__ = "candidates"

    __table_args__ = (
        UniqueConstraint(
            "election_id",
            "numero",
            name="uq_candidate_election_numero",
        ),
        UniqueConstraint(
            "election_id",
            "id",
            name="uq_candidate_election_id",
        ),
        CheckConstraint(
            "numero IS NULL OR numero > 0",
            name="ck_candidate_numero_positive",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4,
    )

    election_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("elections.id"),
        nullable=False,
        index=True,
    )

    libelle: Mapped[str] = mapped_column(String(200))
    candidat_nom: Mapped[str | None] = mapped_column(String(200))
    slogan: Mapped[str | None] = mapped_column(String(255))
    programme: Mapped[str | None] = mapped_column(Text)
    photo_url: Mapped[str | None] = mapped_column(String(500))
    affiche_url: Mapped[str | None] = mapped_column(String(500))
    numero: Mapped[int | None] = mapped_column(Integer)

import uuid
from datetime import datetime
from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, Text, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Election(Base):
    __tablename__ = "elections"
    __table_args__ = (
        CheckConstraint("fermeture > ouverture", name="ck_election_dates"),
        CheckConstraint("type IN ('liste','individuel','referendum')", name="ck_election_type"),
        CheckConstraint(
            "statut IN ('brouillon','ouverte','close','depouillee','publiee')",
            name="ck_election_statut",
        ),
        CheckConstraint(
            "mode_vote IN ('presentiel','distance')",
            name="ck_election_mode_vote",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    nom: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    type: Mapped[str] = mapped_column(String(20))
    committee_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("committees.id"))
    ouverture: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    fermeture: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    classe_cible: Mapped[str | None] = mapped_column(String(50))  # ex: élection de délégués
    max_choix: Mapped[int] = mapped_column(Integer, default=1)
    vote_blanc: Mapped[bool] = mapped_column(Boolean, default=False)
    statut: Mapped[str] = mapped_column(String(20), default="brouillon")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    mode_vote: Mapped[str] = mapped_column(String(20),default="presentiel",nullable=False)
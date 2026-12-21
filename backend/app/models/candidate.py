import uuid
from sqlalchemy import ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Candidate(Base):
    __tablename__ = "candidates"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    election_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("elections.id"), index=True)
    libelle: Mapped[str] = mapped_column(String(200))       # nom de la liste / du candidat / de la réponse
    candidat_nom: Mapped[str | None] = mapped_column(String(200))  # tête de liste (présidence)
    slogan: Mapped[str | None] = mapped_column(String(255))
    programme: Mapped[str | None] = mapped_column(Text)
    photo_url: Mapped[str | None] = mapped_column(String(500))
    affiche_url: Mapped[str | None] = mapped_column(String(500))
    numero: Mapped[int | None] = mapped_column(Integer)
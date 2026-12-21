import uuid
from datetime import datetime
from sqlalchemy import Boolean, DateTime, ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Participation(Base):
    __tablename__ = "participations"

    election_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("elections.id"), primary_key=True)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id"), primary_key=True)
    a_vote: Mapped[bool] = mapped_column(Boolean, default=False)
    vote_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # arrondi à l'heure
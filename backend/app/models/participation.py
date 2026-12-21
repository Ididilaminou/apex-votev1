
import uuid

from sqlalchemy import Boolean, ForeignKey, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Participation(Base):
    __tablename__ = "participations"

    election_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("elections.id"),
        primary_key=True,
    )

    student_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("students.id"),
        primary_key=True,
    )

    a_vote: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("FALSE"),
        nullable=False,
    )

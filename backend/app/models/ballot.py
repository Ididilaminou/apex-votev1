
import uuid

from sqlalchemy import (
    Boolean,
    ForeignKey,
    String,
    Uuid,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Ballot(Base):
    __tablename__ = "ballots"

    __table_args__ = (
        UniqueConstraint(
            "election_id",
            "id",
            name="uq_ballot_election_id",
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

    is_blank: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("FALSE"),
        nullable=False,
    )

    hash_integrite: Mapped[str] = mapped_column(
        String(128),
        nullable=False,
    )

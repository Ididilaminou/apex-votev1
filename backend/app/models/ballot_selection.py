
import uuid

from sqlalchemy import (
    ForeignKeyConstraint,
    UniqueConstraint,
    Uuid
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class BallotSelection(Base):
    __tablename__ = "ballot_selections"

    __table_args__ = (
        UniqueConstraint(
            "ballot_id",
            "candidate_id",
            name="uq_ballot_candidate"
        ),

        ForeignKeyConstraint(
            ["election_id", "ballot_id"],
            ["ballots.election_id", "ballots.id"],
            ondelete="CASCADE",
            name="fk_selection_ballot_election"
        ),

        ForeignKeyConstraint(
            ["election_id", "candidate_id"],
            ["candidates.election_id", "candidates.id"],
            name="fk_selection_candidate_election"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        primary_key=True,
        default=uuid.uuid4
    )

    election_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        nullable=False
    )

    ballot_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        nullable=False,
        index=True
    )

    candidate_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        nullable=False
    )

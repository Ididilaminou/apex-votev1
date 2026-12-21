
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)


ElectionType = Literal["liste", "individuel", "referendum"]
VotingMode = Literal["presentiel", "distance"]
ElectionStatus = Literal[
    "brouillon",
    "ouverte",
    "close",
    "depouillee",
    "publiee",
]


class ElectionCreate(BaseModel):
    nom: str = Field(min_length=3, max_length=200)
    description: str | None = None

    type: ElectionType
    committee_id: UUID

    ouverture: datetime
    fermeture: datetime

    classe_cible: str | None = Field(default=None, max_length=50)

    max_choix: int = Field(default=1, ge=1)
    vote_blanc: bool = False

    mode_vote: VotingMode = "presentiel"

    @model_validator(mode="after")
    def validate_election(self):
        if self.fermeture <= self.ouverture:
            raise ValueError(
                "La fermeture doit être postérieure à l'ouverture."
            )

        if self.ouverture.utcoffset() is None:
            raise ValueError(
                "La date d'ouverture doit contenir un fuseau horaire."
            )

        if self.fermeture.utcoffset() is None:
            raise ValueError(
                "La date de fermeture doit contenir un fuseau horaire."
            )

        return self


class ElectionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    nom: str
    description: str | None
    type: ElectionType
    committee_id: UUID
    ouverture: datetime
    fermeture: datetime
    classe_cible: str | None
    max_choix: int
    vote_blanc: bool
    mode_vote: VotingMode
    statut: ElectionStatus
    created_at: datetime

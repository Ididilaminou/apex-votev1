from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CommitteeCreate(BaseModel):
    nom: str = Field(min_length=2, max_length=100)
    description: str | None = None


class CommitteeUpdate(BaseModel):
    nom: str | None = Field(default=None, min_length=2, max_length=100)
    description: str | None = None
    actif: bool | None = None


class CommitteeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    nom: str
    description: str | None
    logo_url: str | None
    actif: bool
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CandidateCreate(BaseModel):
    libelle: str = Field(min_length=2, max_length=200)  # ex: IAI UNITED
    candidat_nom: str | None = Field(default=None, max_length=200)  # président de la liste
    slogan: str | None = Field(default=None, max_length=255)
    programme: str | None = None
    numero: int | None = Field(default=None, ge=1)


class CandidateUpdate(BaseModel):
    libelle: str | None = Field(default=None, min_length=2, max_length=200)
    candidat_nom: str | None = Field(default=None, max_length=200)
    slogan: str | None = Field(default=None, max_length=255)
    programme: str | None = None
    numero: int | None = Field(default=None, ge=1)


class CandidateResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    election_id: UUID
    libelle: str
    candidat_nom: str | None
    slogan: str | None
    programme: str | None
    photo_url: str | None
    affiche_url: str | None
    numero: int | None
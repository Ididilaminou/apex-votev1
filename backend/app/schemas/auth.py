from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class StudentLogin(BaseModel):
    matricule: str = Field(min_length=2, max_length=30)
    password: str = Field(min_length=1, max_length=128)


class StaffLogin(BaseModel):
    email: str = Field(min_length=5, max_length=150)
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    actor_id: UUID
    role: str
    nom: str
    prenom: str | None = None
    committee_id: UUID | None = None
    permission: str | None = None


class ActorResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    role: str
    nom: str
    prenom: str | None = None
    committee_id: UUID | None = None
    permission: str | None = None

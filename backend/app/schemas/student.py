
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class StudentCreate(BaseModel):
    matricule: str = Field(min_length=2, max_length=30)
    nom: str = Field(min_length=2, max_length=100)
    prenom: str = Field(min_length=2, max_length=100)
    classe: str | None = Field(default=None, max_length=50)
    filiere: str | None = Field(default=None, max_length=100)
    email: EmailStr | None = None
    telephone: str | None = Field(default=None, max_length=30)
    password: str = Field(min_length=12, max_length=128)


class StudentUpdate(BaseModel):
    nom: str | None = Field(default=None, min_length=2, max_length=100)
    prenom: str | None = Field(default=None, min_length=2, max_length=100)
    classe: str | None = Field(default=None, max_length=50)
    filiere: str | None = Field(default=None, max_length=100)
    email: EmailStr | None = None
    telephone: str | None = Field(default=None, max_length=30)
    actif: bool | None = None
    password: str | None = Field(default=None, min_length=12, max_length=128)


class StudentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    matricule: str
    nom: str
    prenom: str
    classe: str | None
    filiere: str | None
    email: str | None
    telephone: str | None
    actif: bool

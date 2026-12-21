import uuid
from sqlalchemy import Boolean, CheckConstraint, ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('admin','comite','auditeur')", name="ck_user_role"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(150), unique=True, index=True)
    nom: Mapped[str] = mapped_column(String(150))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20))
    committee_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("committees.id"))
    permission: Mapped[str | None] = mapped_column(String(50))  # responsable, secretaire, observateur...
    actif: Mapped[bool] = mapped_column(Boolean, default=True)
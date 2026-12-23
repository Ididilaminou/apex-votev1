"""add committee logo URL

Revision ID: a9c2d4e6f801
Revises: c8e2a1b04d17
Create Date: 2026-12-24

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "a9c2d4e6f801"
down_revision: Union[str, Sequence[str], None] = "c8e2a1b04d17"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("committees", sa.Column("logo_url", sa.String(length=500), nullable=True))


def downgrade() -> None:
    op.drop_column("committees", "logo_url")

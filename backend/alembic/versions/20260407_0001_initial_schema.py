"""initial schema

Revision ID: 20260407_0001
Revises:
Create Date: 2026-04-07 23:40:00
"""
from __future__ import annotations

from alembic import op

from app.core.database import Base
from app import models  # noqa: F401

# revision identifiers, used by Alembic.
revision = "20260407_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)

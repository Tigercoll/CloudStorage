"""managed local storage schema

Revision ID: 20260408_0002
Revises: 20260407_0001
Create Date: 2026-04-08 17:45:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "20260408_0002"
down_revision = "20260407_0001"
branch_labels = None
depends_on = None


def _table_exists(inspector: sa.Inspector, table_name: str) -> bool:
    return table_name in inspector.get_table_names()


def _column_exists(inspector: sa.Inspector, table_name: str, column_name: str) -> bool:
    return column_name in {column["name"] for column in inspector.get_columns(table_name)}


def _index_exists(inspector: sa.Inspector, table_name: str, index_name: str) -> bool:
    return index_name in {index["name"] for index in inspector.get_indexes(table_name)}


def _foreign_key_exists(inspector: sa.Inspector, table_name: str, constraint_name: str) -> bool:
    return constraint_name in {fk["name"] for fk in inspector.get_foreign_keys(table_name)}


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not _table_exists(inspector, "storage_directories"):
        op.create_table(
            "storage_directories",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("name", sa.String(length=128), nullable=False),
            sa.Column("absolute_path", sa.Text(), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False),
            sa.Column("is_current", sa.Boolean(), nullable=False),
            sa.Column("is_writable", sa.Boolean(), nullable=False),
            sa.Column("last_check_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_error", sa.Text(), nullable=True),
            sa.Column("created_by", sa.String(length=36), nullable=True),
            sa.Column("updated_by", sa.String(length=36), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
            sa.ForeignKeyConstraint(["updated_by"], ["users.id"]),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("absolute_path"),
        )
        inspector = sa.inspect(bind)

    if not _index_exists(inspector, "storage_directories", op.f("ix_storage_directories_is_current")):
        op.create_index(
            op.f("ix_storage_directories_is_current"),
            "storage_directories",
            ["is_current"],
            unique=False,
        )
    if not _index_exists(inspector, "storage_directories", op.f("ix_storage_directories_status")):
        op.create_index(
            op.f("ix_storage_directories_status"),
            "storage_directories",
            ["status"],
            unique=False,
        )

    if not _column_exists(inspector, "files", "storage_directory_id"):
        with op.batch_alter_table("files") as batch_op:
            batch_op.add_column(sa.Column("storage_directory_id", sa.String(length=36), nullable=True))
            batch_op.create_foreign_key(
                "fk_files_storage_directory_id_storage_directories",
                "storage_directories",
                ["storage_directory_id"],
                ["id"],
            )
        inspector = sa.inspect(bind)
    if not _index_exists(inspector, "files", op.f("ix_files_storage_directory_id")):
        op.create_index(
            op.f("ix_files_storage_directory_id"),
            "files",
            ["storage_directory_id"],
            unique=False,
        )
    if (
        _column_exists(inspector, "files", "storage_directory_id")
        and not _foreign_key_exists(
            inspector,
            "files",
            "fk_files_storage_directory_id_storage_directories",
        )
        and bind.dialect.name != "sqlite"
    ):
        op.create_foreign_key(
            "fk_files_storage_directory_id_storage_directories",
            "files",
            "storage_directories",
            ["storage_directory_id"],
            ["id"],
        )

    if not _column_exists(inspector, "upload_sessions", "storage_directory_id"):
        with op.batch_alter_table("upload_sessions") as batch_op:
            batch_op.add_column(sa.Column("storage_directory_id", sa.String(length=36), nullable=True))
            batch_op.create_foreign_key(
                "fk_upload_sessions_storage_directory_id_storage_directories",
                "storage_directories",
                ["storage_directory_id"],
                ["id"],
            )
        inspector = sa.inspect(bind)
    if not _index_exists(inspector, "upload_sessions", op.f("ix_upload_sessions_storage_directory_id")):
        op.create_index(
            op.f("ix_upload_sessions_storage_directory_id"),
            "upload_sessions",
            ["storage_directory_id"],
            unique=False,
        )
    if (
        _column_exists(inspector, "upload_sessions", "storage_directory_id")
        and not _foreign_key_exists(
            inspector,
            "upload_sessions",
            "fk_upload_sessions_storage_directory_id_storage_directories",
        )
        and bind.dialect.name != "sqlite"
    ):
        op.create_foreign_key(
            "fk_upload_sessions_storage_directory_id_storage_directories",
            "upload_sessions",
            "storage_directories",
            ["storage_directory_id"],
            ["id"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if _table_exists(inspector, "upload_sessions") and _column_exists(
        inspector,
        "upload_sessions",
        "storage_directory_id",
    ):
        if _index_exists(inspector, "upload_sessions", op.f("ix_upload_sessions_storage_directory_id")):
            op.drop_index(op.f("ix_upload_sessions_storage_directory_id"), table_name="upload_sessions")
        with op.batch_alter_table("upload_sessions") as batch_op:
            if _foreign_key_exists(
                inspector,
                "upload_sessions",
                "fk_upload_sessions_storage_directory_id_storage_directories",
            ):
                batch_op.drop_constraint(
                    "fk_upload_sessions_storage_directory_id_storage_directories",
                    type_="foreignkey",
                )
            batch_op.drop_column("storage_directory_id")
        inspector = sa.inspect(bind)

    if _table_exists(inspector, "files") and _column_exists(inspector, "files", "storage_directory_id"):
        if _index_exists(inspector, "files", op.f("ix_files_storage_directory_id")):
            op.drop_index(op.f("ix_files_storage_directory_id"), table_name="files")
        with op.batch_alter_table("files") as batch_op:
            if _foreign_key_exists(
                inspector,
                "files",
                "fk_files_storage_directory_id_storage_directories",
            ):
                batch_op.drop_constraint(
                    "fk_files_storage_directory_id_storage_directories",
                    type_="foreignkey",
                )
            batch_op.drop_column("storage_directory_id")
        inspector = sa.inspect(bind)

    if _table_exists(inspector, "storage_directories"):
        if _index_exists(inspector, "storage_directories", op.f("ix_storage_directories_status")):
            op.drop_index(op.f("ix_storage_directories_status"), table_name="storage_directories")
        if _index_exists(inspector, "storage_directories", op.f("ix_storage_directories_is_current")):
            op.drop_index(op.f("ix_storage_directories_is_current"), table_name="storage_directories")
        op.drop_table("storage_directories")

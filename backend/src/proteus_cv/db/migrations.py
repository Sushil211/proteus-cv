from __future__ import annotations

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine


def ensure_runtime_schema(engine: Engine) -> None:
    with engine.begin() as connection:
        inspector = inspect(connection)
        if "profiles" not in inspector.get_table_names():
            return

        existing_columns = {column["name"] for column in inspector.get_columns("profiles")}
        dialect = connection.dialect.name

        statements: list[str] = []

        def add_column(name: str, sqlite_sql: str, postgres_sql: str) -> None:
            if name in existing_columns:
                return
            statements.append(postgres_sql if dialect == "postgresql" else sqlite_sql)

        add_column(
            "email",
            "ALTER TABLE profiles ADD COLUMN email TEXT",
            "ALTER TABLE profiles ADD COLUMN email TEXT",
        )
        add_column(
            "phone",
            "ALTER TABLE profiles ADD COLUMN phone TEXT",
            "ALTER TABLE profiles ADD COLUMN phone TEXT",
        )
        add_column(
            "professional_links",
            "ALTER TABLE profiles ADD COLUMN professional_links TEXT NOT NULL DEFAULT '{}'",
            "ALTER TABLE profiles ADD COLUMN professional_links JSONB NOT NULL DEFAULT '{}'::jsonb",
        )
        add_column(
            "photo_metadata_json",
            "ALTER TABLE profiles ADD COLUMN photo_metadata_json TEXT NOT NULL DEFAULT '{}'",
            "ALTER TABLE profiles ADD COLUMN photo_metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb",
        )

        for statement in statements:
            connection.execute(text(statement))

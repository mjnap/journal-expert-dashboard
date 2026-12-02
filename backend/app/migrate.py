"""Lightweight SQLite column adds for existing installs."""

from sqlalchemy import text

from .database import engine


def ensure_schema() -> None:
    if not str(engine.url).startswith("sqlite"):
        return
    with engine.begin() as conn:
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(strategies)")).fetchall()}
        if cols and "checklist" not in cols:
            conn.execute(text("ALTER TABLE strategies ADD COLUMN checklist TEXT"))

        case_cols = {
            row[1] for row in conn.execute(text("PRAGMA table_info(backtest_cases)")).fetchall()
        }
        if case_cols and "weekday" not in case_cols:
            conn.execute(text("ALTER TABLE backtest_cases ADD COLUMN weekday VARCHAR(16)"))
        if case_cols and "duration_minutes" not in case_cols:
            conn.execute(text("ALTER TABLE backtest_cases ADD COLUMN duration_minutes FLOAT"))
        if case_cols and "mfe_r" not in case_cols:
            conn.execute(text("ALTER TABLE backtest_cases ADD COLUMN mfe_r FLOAT"))

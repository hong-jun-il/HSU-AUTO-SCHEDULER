"""검사는 DB 없이 돈다. 졸업요건 자료는 DB에 처음 넣는 SQL(sql/ddl_v2/12번)을 메모리의 SQLite에 넣어 읽는다."""

import sqlite3
from pathlib import Path

import pytest

from app.student import catalog, catalog_db

SEED = Path(__file__).resolve().parents[2] / "sql/ddl_v2/12_graduation_data.sql"


def seed_tables() -> catalog_db.Tables:
    connection = sqlite3.connect(":memory:")
    connection.row_factory = sqlite3.Row
    connection.executescript("""
        CREATE TABLE graduation_course (id INTEGER PRIMARY KEY, track, code, name, category, grade, term, cohort_from, cohort_to);
        CREATE TABLE graduation_certification (track PRIMARY KEY, min_count, options, also, source);
        CREATE TABLE graduation_rule (name PRIMARY KEY, value);
    """)
    # SQLite에는 SET NAMES가 없고, 글자 안의 \\를 MySQL과 달리 그대로 둔다
    sql = SEED.read_text(encoding="utf-8").replace("SET NAMES utf8mb4;", "")
    connection.executescript(sql.replace("\\\\", "\\"))
    return {
        name: [dict(row) for row in connection.execute(query)]
        for name, query in catalog_db.QUERIES.items()
    }


@pytest.fixture(autouse=True, scope="session")
def _seed_catalog():
    tables = seed_tables()
    catalog.read_tables = lambda: tables

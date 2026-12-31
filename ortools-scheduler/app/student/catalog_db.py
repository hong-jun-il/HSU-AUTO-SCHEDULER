"""졸업요건 자료를 DB에서 읽는다. 쓰지는 않는다."""

import os
from typing import Any

import pymysql
from pymysql.cursors import DictCursor

Tables = dict[str, list[dict[str, Any]]]

QUERIES = {
    # 같은 과목이 두 번 있으면 먼저 넣은 줄을 쓴다
    "courses": "SELECT track, code, name, category, grade, term, cohort_from, cohort_to"
    " FROM graduation_course ORDER BY id",
    "certifications": "SELECT track, min_count, options, also, source FROM graduation_certification",
    "rules": "SELECT name, value FROM graduation_rule",
}


def read_tables() -> Tables:
    connection = pymysql.connect(
        host=os.environ["DB_HOST"],
        port=int(os.environ.get("DB_PORT", "3306")),
        user=os.environ["DB_USERNAME"],
        password=os.environ["DB_PASSWORD"],
        database=os.environ["DB_DATABASE"],
        charset="utf8mb4",
        cursorclass=DictCursor,
        connect_timeout=3,
        read_timeout=5,
    )
    with connection, connection.cursor() as cursor:
        tables: Tables = {}
        for name, query in QUERIES.items():
            cursor.execute(query)
            tables[name] = list(cursor.fetchall())
        return tables

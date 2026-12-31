"""졸업요건 자료를 DB에서 다시 읽는 규칙 검사."""

import copy

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.student import catalog
from app.student.catalog import CatalogUnavailable, get_catalog
from conftest import seed_tables


@pytest.fixture
def tables(monkeypatch):
    """아직 아무것도 읽지 않은 서버. 돌려준 표를 고치면 DB를 고친 것이 된다."""
    tables = seed_tables()
    monkeypatch.setattr(catalog, "read_tables", lambda: copy.deepcopy(tables))
    monkeypatch.setattr(catalog, "_catalog", None)
    monkeypatch.setattr(catalog, "REFRESH", 0)
    return tables


def points():
    return get_catalog().rules["common"]["points"]


def rule(tables, name):
    return next(row for row in tables["rules"] if row["name"] == name)


def test_DB를_고치면_시간이_지난_뒤에_바뀐다(tables, monkeypatch):
    monkeypatch.setattr(catalog, "REFRESH", 60)
    assert points() == 800
    row = rule(tables, "common")
    row["value"] = row["value"].replace("800", "900")
    assert points() == 800
    monkeypatch.setattr(catalog, "REFRESH", 0)
    assert points() == 900


def test_잘못_고치면_마지막으로_읽은_것을_쓴다(tables, caplog):
    assert points() == 800
    courses = tables["courses"]
    tables["courses"] = [{**courses[0], "track": "없는트랙"}, *courses[1:]]
    assert points() == 800 and "모르는 트랙: 없는트랙" in caplog.text
    tables["courses"] = []
    assert get_catalog().courses_of("웹공학트랙")
    tables["courses"] = courses
    row = rule(tables, "liberal_2024")
    row["value"] = row["value"].replace('"total": 31', '"total": "31"')
    assert get_catalog().rules_for(2024)["liberal"]["total"] == 31


def test_DB에_닿지_못하면_읽은_것을_쓰고_읽은_것이_없으면_503이다(tables, monkeypatch):
    def down():
        raise OSError("DB에 닿지 못했다")

    assert points() == 800
    monkeypatch.setattr(catalog, "read_tables", down)
    assert points() == 800
    monkeypatch.setattr(catalog, "_catalog", None)
    with pytest.raises(CatalogUnavailable):
        get_catalog()
    params = {"admission_year": 2024}
    assert TestClient(app).get("/student/requirements", params=params).status_code == 503

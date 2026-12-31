"""화면에 주는 이수내역 검사. 학생은 지어낸 값이다."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.student import portal
from app.student.catalog import get_catalog
from app.student.graduation import check
from app.student.models import Program, TakenCourse
from app.student.record import build_profile, build_record, fills
from test_portal import _client, _published, _student, page


@pytest.fixture
def student():
    return portal.build_student(
        "2100000",
        portal.parse_basic(page(portal.BASIC)),
        portal.parse_grades(page(portal.GRADES)),
        portal.parse_enrolled(page(portal.ENROLLED)),
        portal.parse_points(page(portal.AUDIT)),
        get_catalog(),
    )


def test_이수내역에_이름과_학번과_성적을_넣지_않는다(student):
    text = json.dumps(build_record(student, get_catalog()), ensure_ascii=False)
    assert not any(secret in text for secret in ("김가상", "2100000", '"A0"', '"C+"'))


def test_누구인지_알아보는_학적을_따로_준다(student):
    assert build_profile(student, get_catalog()) == {
        "name": "김가상",
        "admission_year": 2021,
        "department": "컴퓨터공학부",
        "grade": 2,
        "term": 1,
        "day_or_night": "NIGHT",
        "tracks": ["웹공학트랙", "빅데이터트랙"],
    }


def test_트랙과_학년과_학기별_과목을_돌려준다(student):
    record = build_record(student, get_catalog())
    assert record["tracks"] == ["웹공학트랙", "빅데이터트랙"]
    assert (record["day_or_night"], record["semester"]) == ("NIGHT", "2022-1")
    assert (record["current"]["grade"], record["current"]["term"]) == (2, 1)
    assert (record["next"]["grade"], record["next"]["term"]) == (2, 2)
    assert {(c["grade"], c["term"]) for c in record["courses"]} == {(1, 1), (1, 2), (2, 1)}


def test_졸업요건의_줄을_모두_더하면_졸업학점이다(student):
    graduation = build_record(student, get_catalog())["graduation"]
    lines = graduation["lines"]
    assert [line["key"] for line in lines] == ["track1", "track2", "general", "free"]
    assert sum(line["required"] for line in lines) == graduation["required"]
    assert graduation["earned"] == 22 and graduation["in_progress"] == 3


def test_채울_학점을_모두_더하면_남은_학점이다(student):
    record = build_record(student, get_catalog())
    after = record["graduation"]
    left = after["required"] - after["earned"] - after["in_progress"]
    assert sum(fill["credit"] for fill in record["next"]["fills"]) == left
    # 지금 학기를 다시 짤 때는 지금 듣는 3학점도 아직 채울 것으로 남는다
    assert sum(fill["credit"] for fill in record["current"]["fills"]) >= left + 3


def test_요건마다_부족한_학점은_겹쳐_센다(student):
    record = build_record(student, get_catalog())
    shortages = {(s["kind"], s.get("major")): s["credit"] for s in record["next"]["shortages"]}
    fills = record["next"]["fills"]
    for track in record["tracks"]:
        # 트랙의 줄을 더하면 그 트랙에 부족한 학점이거나, 전기·전필이 남아 그보다 많다
        lines = sum(f["credit"] for f in fills if f.get("major") == track)
        assert lines >= shortages["MAJOR", track] > 0
    # 졸업학점은 모든 줄에 걸친다
    assert shortages["FREE", None] <= sum(f["credit"] for f in fills)
    assert record["admission_year"] == 2021


def test_선택필수는_영역까지_채워야_채운_것이고_수강_중인_과목도_센다(student):
    def selective(*areas, state="done"):
        courses = [
            TakenCourse(code=None, name=f"교양{i}", credits=5, category="선필교", liberal_group="selective", liberal_area=area, taken_year=2021, taken_term=1, state="done" if area else state)
            for i, area in enumerate(areas)
        ]
        record = build_record(student.model_copy(update={"courses": courses}), get_catalog())
        line = next(line for line in record["graduation"]["lines"] if line["key"] == "general")
        return next(part for part in line["parts"] if part["name"] == "선택필수")

    one, two, three = get_catalog().rules["liberal_areas"][:3]
    # 21학번은 3개 영역에서 7학점
    assert selective(one, two)["earned"] == 10 and not selective(one, two)["met"]
    assert selective(one, two, three)["met"]
    # 지금 듣는 과목의 영역은 알 수 없어, 안 들은 영역일 수 있다고 본다
    assert selective(one, two, None, state="in_progress")["met"]


def test_학번에_맞는_편성표를_트랙마다_준다():
    params = {"admission_year": 2023, "tracks": ["웹공학 트랙", "없는트랙"]}
    body = TestClient(app).get("/student/curriculum", params=params).json()
    assert body["없는트랙"] == []
    course = next(c for c in body["웹공학 트랙"] if c["name"] == "웹프로그래밍")
    assert course["type"] in ("MAJOR_REQUIRED", "MAJOR_ELECTIVE") and course["grade"] == 2


def test_졸업요건은_꼭_들을_과목과_졸업_인증을_알려_준다():
    def ask(year, *tracks):
        params = {"admission_year": year, "tracks": tracks}
        return TestClient(app).get("/student/requirements", params=params).json()

    body = ask(2024, "웹공학트랙", "없는트랙")
    assert (body["points"], body["min_gpa"]) == (800, 2.0)
    assert body["general"]["areas"] == 4 and len(body["general"]["courses"]) == 5
    web = body["tracks"]["웹공학트랙"]
    assert len(web["required"]) == 6 and len(web["basic"]) == 1
    assert web["certification"]["min"] == 1
    # 1·2학기에 다 열리는 과목은 한 번만, 학년과 학기 순서로 준다
    assert web["basic"][0]["slots"] == [{"grade": 1, "term": 1}, {"grade": 1, "term": 2}]
    slots = [(c["slots"][0]["grade"], c["slots"][0]["term"]) for c in web["required"]]
    assert slots == sorted(slots) and all(term for _, term in slots)
    assert body["tracks"]["없는트랙"] == {"basic": [], "required": [], "certification": None}
    # 트랙을 아직 정하지 않은 학생
    assert ask(2025)["tracks"] == {}
    # 16학번 이전은 교양 기준을 모른다
    assert ask(2016, "웹공학트랙")["general"] is None
    # IPP에 참여하는 학생만 듣는 과목은 넣지 않는다
    catalog = get_catalog()
    names = [unit["name"] for unit in catalog.units.values()]
    tracks = catalog.requirements(2024, names)["tracks"].values()
    assert not any("(IPP)" in c["name"] for t in tracks for c in t["required"])


def test_대신_인정되는_과목을_들었으면_그_교양필수는_추천하지_않는다(student):
    def names(*taken):
        courses = [
            TakenCourse(code=None, name=n, credits=2, category="교필", liberal_group="basic", taken_year=2021, taken_term=1)
            for n in taken
        ]
        lines = fills(student, get_catalog(), courses)
        return next(f["names"] for f in lines if f["kind"] == "GENERAL_REQUIRED")

    assert student.cohort == 2021
    assert {"사고와 표현", "AI와 SW 기초"} <= set(names())
    left = names("사고와 표현 (읽기와 쓰기)", "문제해결을 위한 코딩 첫 걸음")
    assert not {"사고와 표현", "AI와 SW 기초"} & set(left)


def test_창의융합대학의_학과는_전공필수가_21학점이다(student):
    catalog = get_catalog()
    units = {unit["name"]: uid for uid, unit in catalog.units.items()}

    def required(name, kind):
        program = Program(type=kind, track1=units[name], status="confirmed")
        return check(student, catalog, program)["tracks"][0]["required"]["required"]

    assert required("AI응용학과", "intensive") == 21
    assert required("동양화전공", "intensive") == 15
    assert required("AI응용학과", "conv2") == 15


def test_수강신청한_분반을_그대로_돌려준다(student):
    assert build_record(student, get_catalog())["enrolled"] == {
        "semester": "2022-1",
        "lectures": [
            {"code": "V024003", "section": "A", "name": "웹프로그래밍"},
            {"code": "V022009", "section": "N", "name": "인공지능"},
        ],
    }


def test_성적이_나온_뒤에도_수강신청한_분반은_남는다():
    grades = portal.parse_grades(page(portal.GRADES))
    enrolled = portal.parse_enrolled(page(portal.ENROLLED))
    _published(grades, enrolled, 2)
    record = build_record(_student(grades, enrolled), get_catalog())
    assert not any(course["in_progress"] for course in record["courses"])
    assert len(record["enrolled"]["lectures"]) == 2


def test_수강신청서가_비어_있으면_시간표에_넣을_것이_없다():
    student = _student(portal.parse_grades(page(portal.GRADES)), portal.Enrolled(2022, 1, []))
    assert build_record(student, get_catalog())["enrolled"] is None


def _post(monkeypatch, client: httpx.Client, body: dict):
    read = portal.fetch
    monkeypatch.setattr(
        portal, "fetch", lambda no, pw, catalog: read(no, pw, catalog, client=client)
    )
    return TestClient(app).post("/student/import", json=body)


def test_주소로_불러오면_이수내역을_준다(monkeypatch, caplog):
    response = _post(
        monkeypatch,
        _client("/h_dae/dae_main.html"),
        {"id": "2100000", "password": "pw-1234"},
    )
    assert response.status_code == 200
    assert response.json()["profile"]["name"] == "김가상"
    assert len(response.json()["record"]["courses"]) == 11
    assert not any(secret in caplog.text for secret in ("2100000", "pw-1234"))


def test_로그인에_실패하면_401이다(monkeypatch):
    response = _post(monkeypatch, _client("/"), {"id": "2100000", "password": "pw-1234"})
    assert (response.status_code, response.json()["detail"]) == (401, "LOGIN_FAILED")


def test_화면을_읽지_못하면_502다(monkeypatch):
    def handle(request: httpx.Request) -> httpx.Response:
        if request.url.path == portal.LOGIN:
            to = f"{portal.BASE}/h_dae/dae_main.html"
            return httpx.Response(302, headers={"location": to})
        return httpx.Response(200, content=b"<html></html>")

    client = httpx.Client(base_url=portal.BASE, transport=httpx.MockTransport(handle))
    response = _post(monkeypatch, client, {"id": "2100000", "password": "pw-1234"})
    assert response.status_code == 502


@pytest.mark.parametrize(
    "body",
    [
        {"id": "abc", "password": "pw-1234"},
        {"id": "2100000", "password": ["pw-1234"]},
        {"password": "pw-1234"},
    ],
)
def test_잘못된_요청에도_비밀번호를_되돌려_주지_않는다(body):
    response = TestClient(app).post("/student/import", json=body)
    assert response.status_code == 422 and "pw-1234" not in response.text

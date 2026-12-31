"""읽은 학생을 화면이 쓰는 모양으로 바꾼다: 졸업요건 현황, 학기별 과목, 이번에 채울 학점.

이름과 학적은 build_profile이 따로 돌려준다. 성적과 평점은 쓰는 곳이 없어 여기서 버린다.
"""

from typing import Any

from app.student.catalog import Catalog, norm
from app.student.graduation import check, gpa
from app.student.models import Student, TakenCourse


def _failed_terms(student: Student) -> set[tuple[int, int]]:
    """학점을 받지 못한(F, NP) 과목이 있는 달력 학기."""
    return {
        (int(year), int(term))
        for year, term in (key.split("-") for key in student.failed_credits)
    }


def _term_index(student: Student) -> dict[tuple[int, int], int]:
    """수강한 달력 학기가 몇 번째 학기인지 (1학년 1학기가 0).

    달력 연도가 아니라 순서로 붙인다. 휴학을 하면 달력과 학년이 어긋나기 때문이다.
    모두 F를 받아 이수 과목이 없는 학기도 다닌 학기다.
    """
    current = (student.year - 1) * 2 + student.term - 1
    terms = sorted(
        {(c.taken_year, c.taken_term) for c in student.courses} | _failed_terms(student)
    )
    studying = any(c.state == "in_progress" for c in student.courses)
    last = current if studying else current - 1
    return {t: max(0, last - (len(terms) - 1 - i)) for i, t in enumerate(terms)}


def term_cap(student: Student, catalog: Catalog, index: int) -> int:
    """index번째 학기의 최대 수강신청 학점.

    기본은 18학점이다. 직전 학기에 15학점 이상 신청해 평점 4.0 이상을 받고 F가 없으면 3학점을 더 신청할 수 있다.
    """
    common = catalog.rules["common"]
    base, honor = common["max_credits_per_term"], common["honor_extra"]
    failed = _failed_terms(student)
    graded = {
        (c.taken_year, c.taken_term) for c in student.courses if c.state == "done"
    }
    if not graded | failed:
        return base
    last = max(graded | failed)
    if last in failed or index != _term_index(student).get(last, -2) + 1:
        return base
    rows = [
        c
        for c in student.courses
        if (c.taken_year, c.taken_term) == last and c.state == "done"
    ]
    grade = gpa(rows)
    if (
        sum(c.credits for c in rows) < honor["min_credits"]
        or grade is None
        or grade < honor["min_gpa"]
    ):
        return base
    return base + int(honor["credits"])


def _basic_names(
    student: Student, catalog: Catalog, courses: list[TakenCourse]
) -> list[str]:
    """추천해도 되는 교양필수 과목. 대신 인정되는 과목을 들었으면 뺀다.

    그해 신입생의 교양필수는 학교가 반을 배정하므로 추천하지 않는다.
    """
    rule = catalog.rules_for(student.cohort)["liberal"] or {}
    if (
        rule.get("bulk_enroll")
        and student.year == 1
        and student.cohort == student.calendar_year
    ):
        return []
    undeclared = (
        catalog.admission_units[student.admission_unit_id]["kind"] == "undeclared"
    )
    taken = {norm(c.name) for c in courses}
    return [
        (undeclared and c.get("undeclared_alt")) or c["name"]
        for c in rule.get("basic_courses", [])
        if not taken & {norm(name) for name in c.get("alternatives", [])}
    ]


def _missing_areas(liberal: dict[str, Any]) -> int:
    """아직 안 들은 선택필수 영역 때문에 남는 학점. 영역은 하나에 최소 2학점이다."""
    return max(0, liberal["areas"]["required"] - liberal["areas"]["earned"]) * 2


def shortages(
    student: Student, catalog: Catalog, courses: list[TakenCourse]
) -> list[dict[str, Any]]:
    """요건마다 부족한 학점. fills와 달리 겹쳐 센다: 전필은 그 트랙 전체(MAJOR)와 졸업학점(FREE)에도 들어 있다.

    추천이 무엇을 먼저 채울지 정할 때 쓴다.
    """
    result = check(student, catalog, courses=courses)
    out: list[dict[str, Any]] = []

    def add(kind: str, credit: float, **more: Any) -> None:
        if credit > 0:
            out.append({"kind": kind, "credit": credit, **more})

    for track in result["tracks"]:
        add("BASIC", track["basic"]["short"], major=track["name"])
        add("REQUIRED", track["required"]["short"], major=track["name"])
        add("MAJOR", track["subtotal"]["short"], major=track["name"])
    if liberal := result["liberal"]:
        add("GENERAL_REQUIRED", liberal["basic"]["short"])
        add("GENERAL_SELECTIVE", liberal["selective"]["short"])
        add("GENERAL", liberal["total"]["short"])
    add("FREE", result["total"]["short"])
    return out


def fills(
    student: Student, catalog: Catalog, courses: list[TakenCourse]
) -> list[dict[str, Any]]:
    """졸업까지 부족한 학점을 겹치지 않는 줄로 나눈다. 줄의 학점을 모두 더하면 남은 학점이다."""
    result = check(student, catalog, courses=courses)
    out: list[dict[str, Any]] = []

    def add(kind: str, credit: float, **more: Any) -> None:
        if credit > 0:
            out.append({"kind": kind, "credit": credit, **more})

    for track in result["tracks"]:
        basic, required = track["basic"]["short"], track["required"]["short"]
        add("BASIC", basic, major=track["name"])
        add("REQUIRED", required, major=track["name"])
        # 기초와 필수를 채우고도 모자라는 트랙 학점. 그 트랙의 전공이면 무엇이든 된다
        add("MAJOR", track["subtotal"]["short"] - basic - required, major=track["name"])
    liberal = result["liberal"]
    if liberal:
        basic = liberal["basic"]["short"]
        # 열린 강의가 어느 영역인지는 자료에 없다. 안 들은 영역의 몫(areas)은 추천으로 줄었다고 볼 수 없다
        areas = _missing_areas(liberal)
        selective = max(liberal["selective"]["short"], areas)
        add("GENERAL_REQUIRED", basic, names=_basic_names(student, catalog, courses))
        add("GENERAL_SELECTIVE", selective, areas=areas)
        add("GENERAL", liberal["total"]["short"] - basic - selective)
    add("FREE", result["free_credits_needed"])
    return out


def _graduation(result: dict[str, Any]) -> dict[str, Any]:
    """졸업요건 현황. 줄(트랙, 교양, 자유선택)의 기준을 모두 더하면 졸업학점이다."""

    def line(key: str, name: str, row: dict[str, Any], parts: list) -> dict[str, Any]:
        return {
            "key": key,
            "name": name,
            "earned": row["earned"],
            "in_progress": row["in_progress"],
            "required": row["required"],
            "parts": [
                {
                    "name": label,
                    "earned": part["earned"] + part["in_progress"],
                    "required": part["required"],
                    "met": part["met"],
                }
                for label, part in parts
                if part["required"]
            ],
        }

    lines = [
        line(
            f"track{t['slot']}",
            t["name"],
            t["subtotal"],
            [("기초", t["basic"]), ("필수", t["required"])],
        )
        for t in result["tracks"]
    ]
    liberal = result["liberal"]
    if liberal:
        areas = liberal["areas"]
        # 학점을 채웠어도 들은 영역이 모자라면 채운 것이 아니다
        selective = {
            **liberal["selective"],
            "met": liberal["selective"]["met"]
            and areas["earned"] + areas["unknown"] >= areas["required"],
        }
        lines.append(
            line(
                "general",
                "교양",
                liberal["total"],
                [("교필", liberal["basic"]), ("선택필수", selective)],
            )
        )
    total = result["total"]
    # 자유선택: 어느 줄에도 들지 않았거나 기준을 넘긴 학점
    free = {"name": "자유선택", "key": "free", "parts": []}
    room = max(0, total["required"] - sum(row["required"] for row in lines))
    used_done = sum(min(row["earned"], row["required"]) for row in lines)
    used_all = sum(
        min(row["earned"] + row["in_progress"], row["required"]) for row in lines
    )
    earned = total["earned"] - used_done
    free_all = total["earned"] + total["in_progress"] - used_all
    lines.append(
        {
            **free,
            "earned": earned,
            "in_progress": max(0, free_all - earned),
            "required": room,
        }
    )
    return {
        "earned": total["earned"],
        "in_progress": total["in_progress"],
        "required": total["required"],
        "remaining": result["remaining_credits"],
        "lines": lines,
    }


def build_profile(student: Student, catalog: Catalog) -> dict[str, Any]:
    """누구인지 알아보는 데 쓰는 학적. 학번은 부른 쪽이 이미 안다."""
    return {
        "name": student.name,
        "admission_year": student.cohort,
        "department": catalog.admission_units[student.admission_unit_id]["name"],
        "grade": student.year,
        "term": student.term,
        "day_or_night": _day_or_night(student),
        "tracks": _tracks(student, catalog),
    }


def _day_or_night(student: Student) -> str:
    return "NIGHT" if student.day_night == "야간" else "DAY"


def _tracks(student: Student, catalog: Catalog) -> list[str]:
    names = (catalog.unit_name(student.program.track1), catalog.unit_name(student.program.track2))
    return [name for name in names if name]


def build_record(student: Student, catalog: Catalog) -> dict[str, Any]:
    catalog = catalog.for_cohort(student.cohort)
    index = _term_index(student)
    now = (student.calendar_year, student.calendar_term)
    position = (student.year - 1) * 2 + student.term - 1

    def plan(at: int, courses: list[TakenCourse]) -> dict[str, Any]:
        return {
            "grade": min(at // 2 + 1, 4),
            "term": at % 2 + 1,
            "max_credit": term_cap(student, catalog, at),
            "fills": fills(student, catalog, courses),
            "shortages": shortages(student, catalog, courses),
        }

    return {
        "admission_year": student.cohort,
        "day_or_night": _day_or_night(student),
        "tracks": _tracks(student, catalog),
        "semester": f"{now[0]}-{now[1]}",
        "graduation": _graduation(check(student, catalog)),
        "courses": [
            {
                "code": c.code,
                "name": c.name,
                "credit": c.credits,
                "category": c.category,
                "semester": f"{c.taken_year}-{c.taken_term}",
                "grade": index[(c.taken_year, c.taken_term)] // 2 + 1,
                "term": index[(c.taken_year, c.taken_term)] % 2 + 1,
                "in_progress": c.state == "in_progress",
            }
            for c in student.courses
        ],
        # 화면이 이 분반들을 그 학기의 시간표에 넣는다
        "enrolled": student.enrolled and student.enrolled.model_dump(),
        # 지금 학기를 다시 짤 때는 지금 듣는 과목을 들은 것으로 치지 않는다. 다음 학기를 짤 때는 친다
        "current": plan(
            position,
            [c for c in student.courses if (c.taken_year, c.taken_term) != now],
        ),
        "next": plan(position + 1, student.courses),
    }

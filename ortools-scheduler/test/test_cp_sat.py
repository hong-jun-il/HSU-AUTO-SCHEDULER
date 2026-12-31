# 실행: ortools-scheduler 폴더에서 `python -m pytest test`
import io
import contextlib
from app.schemas.common.course_schema import CourseSchema
from app.schemas.common.constraints_schema import ConstraintsSchema
from app.services.CP_SAT import HSU_AUTO_SCHEDULER_CP_SAT

HOUR = 60


def make_course(
    id,
    code,
    schedules,
    credit=3,
    section="A",
    requirement_types=("MAJOR_ELECTIVE",),
    delivery_method="FACE_TO_FACE",
    grades=(3,),
    place="",
):
    return CourseSchema(
        id=id,
        course_id=code,
        code=code,
        name=code,
        credit=credit,
        professors=f"교수{id}",
        requirement_types=list(requirement_types),
        delivery_method=delivery_method,
        day_or_night="DAY",
        section=section,
        grades=list(grades),
        offline_schedules=[
            dict(id=f"{id}-{n}", day=day, start_time=start, end_time=end, place=place)
            for n, (day, start, end) in enumerate(schedules)
        ],
    )


def recommend(courses, pre_selected=(), **constraints):
    values = dict(
        max_credit=18,
        major_basic=0,
        major_required=0,
        major_elective=0,
        daily_lecture_limit=3,
    )
    values.update(constraints)

    with contextlib.redirect_stdout(io.StringIO()):
        return HSU_AUTO_SCHEDULER_CP_SAT(
            list(courses), list(pre_selected), ConstraintsSchema(**values)
        )


def codes_of(solution):
    return {course.code for course in solution.selected_courses}


def ids_of(solution):
    return {course.id for course in solution.selected_courses}


def test_후보가_없으면_빈_결과():
    result = recommend([])

    assert result["total_solution_count"] == 0
    assert result["solutions"] == []


def test_같은_요일에_두_번_수업하는_강의도_고를_수_있다():
    twice_a_day = make_course(
        "1", "A", [("SAT", 13 * HOUR, 14 * HOUR), ("SAT", 15 * HOUR, 16 * HOUR)]
    )
    other = make_course("2", "B", [("MON", 9 * HOUR, 10 * HOUR)])

    result = recommend([twice_a_day, other])
    assert codes_of(result["solutions"][0]) == {"A", "B"}

    result = recommend([twice_a_day, other], pre_selected=[twice_a_day])
    assert "A" in codes_of(result["solutions"][0])


def test_같은_요일_두_번째_수업과_겹치는_강의는_함께_고르지_않는다():
    twice_a_day = make_course(
        "1", "A", [("MON", 9 * HOUR, 10 * HOUR), ("MON", 14 * HOUR, 16 * HOUR)]
    )
    overlaps_second = make_course("2", "B", [("MON", 15 * HOUR, 17 * HOUR)])

    result = recommend([twice_a_day, overlaps_second])

    for solution in result["solutions"]:
        assert codes_of(solution) != {"A", "B"}


def test_미리_선택한_강의는_모든_해에_들어간다():
    pre_selected = make_course("1", "A", [("MON", 9 * HOUR, 10 * HOUR)], section="B")
    others = [
        make_course(str(n), code, [(day, 13 * HOUR, 15 * HOUR)])
        for n, (code, day) in enumerate(
            [("B", "MON"), ("C", "TUE"), ("D", "WED")], start=2
        )
    ]

    result = recommend([pre_selected, *others], pre_selected=[pre_selected])

    assert result["total_solution_count"] > 0
    for solution in result["solutions"]:
        assert "1" in ids_of(solution)


def test_최대_학점과_하루_최대_강의수를_넘지_않는다():
    courses = [
        make_course(str(n), f"C{n}", [("MON", (9 + n) * HOUR, (10 + n) * HOUR)])
        for n in range(6)
    ]

    result = recommend(courses, max_credit=9, daily_lecture_limit=2)

    for solution in result["solutions"]:
        assert solution.total_credit <= 9
        assert len(solution.selected_courses) <= 2


def test_이수_구분_최소_학점을_지킨다():
    required = make_course(
        "1", "R", [("MON", 9 * HOUR, 12 * HOUR)], requirement_types=["MAJOR_REQUIRED"]
    )
    elective = make_course("2", "E", [("MON", 9 * HOUR, 12 * HOUR)])

    result = recommend([required, elective], major_required=3)

    assert result["total_solution_count"] > 0
    for solution in result["solutions"]:
        assert "R" in codes_of(solution)
        assert solution.total_major_required_credit == 3


def test_과목_조합은_서로_다르고_앞_조합의_부분집합이_아니다():
    courses = [
        make_course(f"{code}{section}", code, [(day, start * HOUR, (start + 2) * HOUR)], section=section)
        for code, sections in {
            "A": [("1", "MON", 9), ("2", "TUE", 9)],
            "B": [("1", "MON", 11), ("2", "WED", 9)],
            "C": [("1", "MON", 13), ("2", "THU", 9)],
            "D": [("1", "TUE", 13)],
            "E": [("1", "WED", 13)],
        }.items()
        for section, day, start in sections
    ]

    result = recommend(courses, max_credit=9)
    solutions = result["solutions"]

    combinations = []
    for solution in solutions:
        if solution.alternative_index == 1:
            combinations.append(codes_of(solution))

    assert result["total_combination_count"] == len(combinations) > 1

    for n, combination in enumerate(combinations):
        for earlier in combinations[:n]:
            assert not combination <= earlier


def test_같은_조합의_분반_배치는_과목은_같고_분반은_다르다():
    courses = [
        make_course(f"{code}{section}", code, [(day, 9 * HOUR, 11 * HOUR)], section=section)
        for code in ["A", "B"]
        for section, day in [("1", "MON" if code == "A" else "TUE"), ("2", "WED" if code == "A" else "THU")]
    ]

    result = recommend(courses)
    first_combination = [s for s in result["solutions"] if s.combination_index == 1]

    assert len(first_combination) == 4
    assert all(s.alternative_count == 4 for s in first_combination)
    assert [s.alternative_index for s in first_combination] == [1, 2, 3, 4]
    assert all(codes_of(s) == {"A", "B"} for s in first_combination)
    assert len({frozenset(ids_of(s)) for s in first_combination}) == 4


def test_수업_시간이_같은_분반은_하나로_묶어_알려준다():
    same_time = [
        make_course(str(n), "A", [("MON", 9 * HOUR, 11 * HOUR)], section=section)
        for n, section in enumerate(["A", "B", "C"], start=1)
    ]
    other_time = make_course("9", "A", [("TUE", 9 * HOUR, 11 * HOUR)], section="D")

    result = recommend([*same_time, other_time])

    # 시간이 다른 배치는 두 가지뿐이다
    assert result["total_solution_count"] == 2

    monday = next(s for s in result["solutions"] if "1" in ids_of(s))
    assert [section.section for section in monday.same_time_sections["1"]] == ["B", "C"]


def test_학점이_같으면_학교_가는_날이_적은_시간표가_먼저다():
    # A, B를 월요일에 몰아 듣는 배치와 이틀에 나눠 듣는 배치
    courses = [
        make_course("1", "A", [("MON", 9 * HOUR, 11 * HOUR)], section="1"),
        make_course("2", "B", [("MON", 11 * HOUR, 13 * HOUR)], section="1"),
        make_course("3", "B", [("TUE", 11 * HOUR, 13 * HOUR)], section="2"),
    ]

    result = recommend(courses)

    assert ids_of(result["solutions"][0]) == {"1", "2"}
    assert ids_of(result["solutions"][1]) == {"1", "3"}


def test_학점이_많은_조합이_먼저다():
    courses = [
        make_course("1", "A", [("MON", 9 * HOUR, 12 * HOUR)]),
        make_course("2", "B", [("MON", 9 * HOUR, 12 * HOUR)], credit=2),
        make_course("3", "C", [("TUE", 9 * HOUR, 12 * HOUR)]),
    ]

    result = recommend(courses)

    assert codes_of(result["solutions"][0]) == {"A", "C"}
    assert result["solutions"][0].total_credit == 6


def test_하루에_6시간_넘게_몰리는_배치보다_하루_더_나가는_배치가_먼저다():
    # A, B, C(각 3시간)를 월요일에 9시간 연달아 듣는 배치와, C만 화요일로 옮긴 배치
    courses = [
        make_course("1", "A", [("MON", 9 * HOUR, 12 * HOUR)]),
        make_course("2", "B", [("MON", 12 * HOUR, 15 * HOUR)]),
        make_course("3", "C", [("MON", 15 * HOUR, 18 * HOUR)], section="1"),
        make_course("4", "C", [("TUE", 15 * HOUR, 18 * HOUR)], section="2"),
    ]

    result = recommend(courses)

    assert ids_of(result["solutions"][0]) == {"1", "2", "4"}
    assert ids_of(result["solutions"][1]) == {"1", "2", "3"}


def make_exam_course(id, code, schedules, **more):
    return make_course(
        id, code, schedules, delivery_method="ONLINE", place="시험시간", **more
    )


def test_시험_시간은_학교_가는_날과_공강과_하루_강의수에_넣지_않는다():
    courses = [
        make_course("1", "A", [("MON", 9 * HOUR, 12 * HOUR)]),
        make_exam_course("2", "B", [("MON", 15 * HOUR, 16 * HOUR)]),
        make_exam_course("3", "C", [("TUE", 15 * HOUR, 16 * HOUR)]),
    ]

    best = recommend(courses, daily_lecture_limit=1)["solutions"][0]

    assert codes_of(best) == {"A", "B", "C"}
    assert best.total_course_gap == 0
    assert "TUE" in best.no_class_days
    assert "MON" not in best.no_class_days


def test_시험_시간과_겹치는_수업은_함께_고르지_않는다():
    courses = [
        make_course("1", "A", [("MON", 9 * HOUR, 12 * HOUR)]),
        make_exam_course("2", "B", [("MON", 11 * HOUR, 12 * HOUR)]),
        make_exam_course("3", "C", [("MON", 11 * HOUR, 13 * HOUR)]),
    ]

    for solution in recommend(courses)["solutions"]:
        assert len(solution.selected_courses) == 1


def test_시험_시간과_수업_시간이_같은_분반은_묶지_않는다():
    time = [("MON", 9 * HOUR, 12 * HOUR)]
    courses = [
        make_course("1", "A", time, section="A", delivery_method="ONLINE"),
        make_exam_course("2", "A", time, section="B"),
    ]

    solutions = recommend(courses)["solutions"]

    # 매주 나가지 않아도 되는 분반이 먼저다
    assert [ids_of(solution) for solution in solutions] == [{"2"}, {"1"}]

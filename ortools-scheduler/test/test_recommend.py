# 실행: ortools-scheduler 폴더에서 `python -m pytest test`
from app.schemas.recommend_schema import RecommendRequestSchema
from app.services.recommend import recommend
from test_cp_sat import HOUR, codes_of, ids_of, make_course

DAYS = ["MON", "TUE", "WED", "THU", "FRI"]


def at(slot, hours=3):
    """겹치지 않는 자리. 하루에 세 칸씩 다섯 요일이다"""
    start = (9 + 4 * (slot // 5)) * HOUR
    return [(DAYS[slot % 5], start, start + hours * HOUR)]


def run(courses, lines, eligible, **more):
    values = dict(max_credit=18, daily_lecture_limit=3, must_ids=[], must_codes=[])
    values.update(more)
    return recommend(
        RecommendRequestSchema(
            courses=courses,
            lines=[dict(credit=credit, weight=weight) for credit, weight in lines],
            eligible=eligible,
            **values,
        )
    )["solutions"]


def test_줄마다_정한_학점만큼만_채운다():
    courses = [make_course(str(i), code, at(i)) for i, code in enumerate("ABCDEF")]
    eligible = dict(A=[0], B=[0], C=[0], D=[1], E=[1], F=[1])
    solutions = run(courses, [(6, 5), (3, 2)], eligible)
    assert solutions[0].total_credit == 9
    assert len(codes_of(solutions[0]) & set("ABC")) == 2


def test_열린_강의가_모자라면_채울_수_있는_만큼만_채운다():
    courses = [make_course("1", "A", at(0)), make_course("2", "D", at(1))]
    solutions = run(courses, [(9, 5), (3, 2)], dict(A=[0], D=[1]))
    assert codes_of(solutions[0]) == {"A", "D"}


def test_최대_학점이_모자라면_앞의_줄부터_채운다():
    courses = [make_course(str(i), code, at(i)) for i, code in enumerate("ABCD")]
    eligible = dict(A=[1], B=[1], C=[0], D=[0])
    solutions = run(courses, [(6, 5), (6, 2)], eligible, max_credit=6)
    assert codes_of(solutions[0]) == {"C", "D"}


def test_과목_하나로_두_줄을_채우지_않는다():
    courses = [make_course("1", "A", at(0)), make_course("2", "B", at(1))]
    solutions = run(courses, [(3, 5), (3, 3)], dict(A=[0, 1], B=[1]))
    assert codes_of(solutions[0]) == {"A", "B"}


def test_꼭_넣을_분반과_과목은_반드시_들어간다():
    courses = [
        make_course("1", "A", at(0), section="A"),
        make_course("2", "A", at(1), section="B"),
        make_course("3", "B", at(1), section="A"),
        make_course("4", "B", at(2), section="B"),
        make_course("5", "C", at(3)),
    ]
    solutions = run(courses, [(3, 5)], dict(C=[0]), must_ids=["2"], must_codes=["B"])
    assert all({"2", "4", "5"} == ids_of(solution) for solution in solutions)


def test_줄을_채우지_않는_꼭_넣을_과목이_있어도_부족한_학점을_따로_채운다():
    # A는 재수강이라 어느 줄에도 들지 않는다. 줄의 3학점은 B로 채운다
    courses = [make_course("1", "A", at(0)), make_course("2", "B", at(1))]
    solutions = run(courses, [(3, 5)], dict(B=[0]), must_ids=["1"])
    assert codes_of(solutions[0]) == {"A", "B"}


def test_꼭_넣을_과목이_서로_겹치면_해가_없다():
    courses = [make_course("1", "A", at(0)), make_course("2", "B", at(0))]
    assert run(courses, [(3, 5)], dict(A=[0]), must_ids=["1", "2"]) == []


def test_이름이_같은_과목은_하나만_고른다():
    courses = [make_course("1", "A", at(0)), make_course("2", "B", at(1))]
    courses[0].name, courses[1].name = "웹 프로그래밍", "웹프로그래밍"
    solutions = run(courses, [(6, 5)], dict(A=[0], B=[0]))
    assert all(solution.total_credit == 3 for solution in solutions)


def test_교양보다_전공이_다른_시간표를_먼저_보여_준다():
    majors = [make_course(f"m{i}", f"M{i}", at(i)) for i in range(3)]
    generals = [make_course(f"g{i}", f"G{i}", at(5 + i)) for i in range(5)]
    eligible = {f"M{i}": [0] for i in range(3)} | {f"G{i}": [1] for i in range(5)}
    solutions = run([*majors, *generals], [(6, 5), (3, 2)], eligible)
    first = [s for s in solutions if s.alternative_index == 1][:3]
    assert len({frozenset(codes_of(s) & {"M0", "M1", "M2"}) for s in first}) == 3
    assert all(s.total_credit == 9 for s in solutions)


def test_하루_최대_강의와_최대_학점을_넘지_않는다():
    courses = [
        make_course(str(i), f"C{i}", [("MON", (9 + i) * HOUR, (10 + i) * HOUR)])
        for i in range(6)
    ]
    eligible = {f"C{i}": [0] for i in range(6)}
    solutions = run(courses, [(18, 5)], eligible, daily_lecture_limit=2)
    assert {len(s.selected_courses) for s in solutions} == {2}


def test_전학년_전공보다_내_학년_전공을_먼저_고른다():
    courses = [
        make_course("1", "ALL", at(0), grades=(0,)),
        make_course("2", "MINE", at(1), grades=(3,)),
    ]
    solutions = run(courses, [(3, 3)], dict(ALL=[0], MINE=[0]))
    assert codes_of(solutions[0]) == {"MINE"}

"""채울 학점에 맞춰 시간표를 추천한다.

"전필 3학점, 교양 3학점"처럼 줄로 나뉜 학점을 최대 학점 안에서 되도록 많이 채운다.
줄의 학점은 꼭 지켜야 하는 최솟값이 아니다. 열린 강의가 모자라면 채울 수 있는 만큼만 채운다.
"""

import time
from collections import defaultdict
from ortools.sat.python import cp_model
from app.schemas.common.course_schema import CourseSchema
from app.schemas.common.enums import DeliveryMethodEnum
from app.schemas.recommend_schema import RecommendRequestSchema
from app.services.CP_SAT import (
    COMBINATION_TIME_LIMIT,
    MAX_COMBINATION_COUNT,
    TOTAL_TIME_LIMIT,
    TimetableModel,
    find_section_alternatives,
    solve,
)
from app.services.constraints import (
    add_daily_lecture_limit_constraint,
    add_deduplicated_course_constraint,
    add_max_credit_constraint,
    add_non_overlapping_schedule_constraint,
)
from app.services.objective import get_shape_penalty
from app.services.solution_builder import build_solution
from app.utils.get_sessions_by_day import get_sessions_by_day
from app.utils.group_same_time_sections import group_same_time_sections

# 전공 줄로 보는 무게. 이보다 가벼운 줄(교양, 자유선택)은 과목만 바꿔도 비슷한 시간표가 끝없이 나온다
MAJOR_WEIGHT = 3


# 전공 줄을 채울 수 있는 과목들
def _major_codes(request: RecommendRequestSchema) -> set[str]:
    return {
        code
        for code, lines in request.eligible.items()
        if any(request.lines[line].weight >= MAJOR_WEIGHT for line in lines)
    }


# 줄마다 채운 학점으로 점수 식을 만드는 함수. 클수록 좋다
#   1. 줄에 채운 학점이 많을수록
#   2. 먼저 채울 줄(전기·전필 > 전선 > 교양 > 자유선택)을 채울수록
#   3. 어느 줄에도 들지 않고 버려지는 학점이 적을수록
#   4. 전학년 전공이 적을수록 (인턴십이나 융합 프로젝트처럼 따로 뽑는 수업이 많다)
#   5. 온라인 강의가 많을수록
# 위 순위가 아래 순위에 뒤집히지 않게, 아래 순위들이 낼 수 있는 값의 합보다 크게 가중치를 잡는다
def get_fill_score(
    model: cp_model.CpModel,
    is_selected,
    courses: list[CourseSchema],
    code_to_indices: dict[str, list[int]],
    request: RecommendRequestSchema,
):
    lines = request.lines
    must_codes = {
        *request.must_codes,
        *(course.code for course in courses if course.id in set(request.must_ids)),
    }
    credits_by_line: defaultdict[int, list] = defaultdict(list)

    for code, indices in code_to_indices.items():
        selected = sum(is_selected[i] for i in indices)
        # 과목 하나는 많아야 한 줄만 채운다. 전필이면서 전선인 과목을 두 번 세지 않는다
        assigned = []
        for line in request.eligible.get(code, []):
            var = model.NewBoolVar(f"{code}_fills_{line}")
            assigned.append(var)
            credits_by_line[line].append(courses[indices[0]].credit * var)
        model.Add(sum(assigned) <= selected)
        # 꼭 넣을 과목이 아니면 줄을 채우는 것만 고른다
        if code not in must_codes:
            model.Add(selected <= sum(assigned))

    largest = max((course.credit for course in courses), default=1)
    filled = []
    for number, line in enumerate(lines):
        var = model.NewIntVar(0, line.credit, f"line{number}_filled")
        model.Add(var <= sum(credits_by_line[number]))
        # 이미 다 채운 줄에 과목을 더 얹지 않는다. 마지막 과목이 조금 넘치는 것은 둔다
        model.Add(sum(credits_by_line[number]) <= line.credit + largest - 1)
        filled.append(var)

    total = sum(course.credit * cur for course, cur in zip(courses, is_selected))
    online = sum(
        cur
        for course, cur in zip(courses, is_selected)
        if course.delivery_method == DeliveryMethodEnum.ONLINE
    )
    majors = _major_codes(request)
    all_grade = sum(
        cur
        for course, cur in zip(courses, is_selected)
        if 0 in course.grades and course.code in majors
    )
    # 과목마다 1학점은 넘으므로, 고른 강의 수는 최대 학점을 넘지 않는다
    cap = request.max_credit
    all_grade_weight = cap + 1
    waste_weight = all_grade_weight * cap + cap + 1
    rank_weight = waste_weight * (cap + 1)
    top = max((line.weight for line in lines), default=0)
    fill_weight = rank_weight * (top * cap + 1)

    return (
        fill_weight * sum(filled)
        + rank_weight * sum(line.weight * var for line, var in zip(lines, filled))
        - waste_weight * (total - sum(filled))
        - all_grade_weight * all_grade
        + online
    ), sum(filled)


def build_model(courses: list[CourseSchema], request: RecommendRequestSchema):
    model = cp_model.CpModel()
    is_selected = [model.NewBoolVar(f"course{i}") for i in range(len(courses))]

    code_to_indices: defaultdict[str, list[int]] = defaultdict(list)
    name_to_indices: defaultdict[str, list[int]] = defaultdict(list)
    for i, course in enumerate(courses):
        code_to_indices[course.code].append(i)
        # 코드는 다르지만 이름이 같은 과목은 같은 과목이 학과마다 따로 열린 것이다
        name_to_indices["".join(course.name.split())].append(i)

    must_ids = set(request.must_ids)
    for i, course in enumerate(courses):
        if course.id in must_ids:
            model.Add(is_selected[i] == 1)
    for code in request.must_codes:
        model.AddExactlyOne(is_selected[i] for i in code_to_indices[code])

    sessions_by_day = get_sessions_by_day(courses)
    add_max_credit_constraint(courses, model, is_selected, request.max_credit)
    add_deduplicated_course_constraint(model, is_selected, code_to_indices)
    add_deduplicated_course_constraint(model, is_selected, name_to_indices)
    add_daily_lecture_limit_constraint(
        model, is_selected, sessions_by_day, request.daily_lecture_limit
    )
    add_non_overlapping_schedule_constraint(model, is_selected, sessions_by_day)

    score, filled = get_fill_score(
        model, is_selected, courses, code_to_indices, request
    )
    return TimetableModel(
        model=model,
        is_selected=is_selected,
        courses=courses,
        course_code_to_indices=code_to_indices,
        priority_score=score,
        shape_penalty=get_shape_penalty(
            model, is_selected, sessions_by_day, request.daily_lecture_limit
        ),
    ), filled


# 서로 다른 과목 조합을 좋은 순서대로 찾는 함수
# 먼저 전공 과목이 하나라도 다른 조합을 찾는다. 그러지 않으면 교양 하나만 바뀐 시간표가 열 개 나온다
# 전공을 바꿔서는 첫 시간표만큼 채울 수 없게 되면, 그때부터는 교양만 다른 조합도 받는다
def find_combinations(
    base: TimetableModel, filled, request: RecommendRequestSchema, deadline: float
) -> list[list[int]]:
    courses, is_selected = base.courses, base.is_selected
    major_codes = _major_codes(request)
    first = solve(base, deadline)
    if first is None:
        return []

    def credit_of(indices: list[int]) -> int:
        return sum(courses[i].credit for i in indices)

    combinations = [first]
    # 앞의 조합보다 덜 채우는 시간표는 다른 조합이 남아 있는 동안 받지 않는다
    strict, loose = base.clone(), base.clone()
    strict.model.Add(filled >= _filled_credit(first, courses, request))

    def forbid(model: TimetableModel, combination: list[int], codes: set[str] | None):
        chosen = {courses[i].code for i in combination}
        others = [
            is_selected[i]
            for code, indices in base.course_code_to_indices.items()
            if code not in chosen and (codes is None or code in codes)
            for i in indices
        ]
        # 바꿀 과목이 없으면 빈 조건이 되어 해가 없다
        model.model.AddBoolOr(others)

    forbid(strict, first, major_codes)
    forbid(loose, first, None)
    only_major = True
    while len(combinations) < MAX_COMBINATION_COUNT:
        found = solve(strict if only_major else loose, deadline)
        if found is None:
            if not only_major:
                break
            only_major = False
            continue
        combinations.append(found)
        forbid(strict, found, major_codes)
        forbid(loose, found, None)

    return combinations


# 고른 과목들이 줄을 최대로 채우면 몇 학점인지 세는 함수
def _filled_credit(
    indices: list[int], courses: list[CourseSchema], request: RecommendRequestSchema
) -> int:
    model = cp_model.CpModel()
    by_line: defaultdict[int, list] = defaultdict(list)
    for i in indices:
        assigned = []
        for line in request.eligible.get(courses[i].code, []):
            var = model.NewBoolVar("")
            assigned.append(var)
            by_line[line].append(courses[i].credit * var)
        model.AddAtMostOne(assigned)
    filled = []
    for number, line in enumerate(request.lines):
        var = model.NewIntVar(0, line.credit, "")
        model.Add(var <= sum(by_line[number]))
        filled.append(var)
    model.Maximize(sum(filled))
    solver = cp_model.CpSolver()
    solver.parameters.num_workers = 1
    solver.Solve(model)
    return round(solver.ObjectiveValue())


def recommend(request: RecommendRequestSchema):
    started = time.perf_counter()
    must = [course for course in request.courses if course.id in set(request.must_ids)]
    courses, same_time_sections = group_same_time_sections(request.courses, must)
    timetable_model, filled = build_model(courses, request)
    combinations = find_combinations(
        timetable_model, filled, request, started + COMBINATION_TIME_LIMIT
    )
    alternatives = find_section_alternatives(
        timetable_model, combinations, started + TOTAL_TIME_LIMIT
    )

    solutions = []
    for number, arrangements in enumerate(alternatives, start=1):
        for order, indices in enumerate(arrangements, start=1):
            solutions.append(
                build_solution(
                    selected_courses=[courses[i] for i in indices],
                    same_time_sections=same_time_sections,
                    solution_index=len(solutions) + 1,
                    combination_index=number,
                    alternative_index=order,
                    alternative_count=len(arrangements),
                )
            )
    return {"total_combination_count": len(combinations), "solutions": solutions}

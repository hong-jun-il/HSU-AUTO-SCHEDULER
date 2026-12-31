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
    run_solver,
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


# 전공의 요건을 채우는 과목들
def _major_codes(request: RecommendRequestSchema) -> set[str]:
    return {
        code
        for code, places in request.places.items()
        if any(request.goals[goal].major for place in places for goal in place.goals)
    }


# 채운 학점으로 점수 식을 만드는 함수. 클수록 좋다
#   1. 졸업까지 남은 학점(줄)을 많이 줄일수록
#   2. 정해진 과목으로만 채우는 요건(전공기초, 전공필수, 교양필수)을 많이 메울수록
#      다른 과목으로 대신할 수 없어 빠뜨리면 졸업하지 못한다
#   3. 트랙의 부족한 학점을 많이 메울수록. 전공은 열리는 학기가 정해져 있어 교양보다 먼저 채운다
#      전공기초와 전공필수는 트랙 학점도 함께 메워, 자리가 모자라면 교양필수보다 앞선다
#   4. 교양의 부족한 요건과 졸업학점을 많이 메울수록
#   5. 어느 줄에도 들지 않고 버려지는 학점이 적을수록
#   6. 전학년 전공이 적을수록 (인턴십이나 융합 프로젝트처럼 따로 뽑는 수업이 많다)
#   7. 온라인 강의가 많을수록
# coursefit의 시간표 추천에는 2가 없어서, 교양필수가 전공선택보다 뒤에 온다
# 위 순위가 아래 순위에 뒤집히지 않게, 아래 순위들이 낼 수 있는 값의 합보다 크게 가중치를 잡는다
def get_fill_score(
    model: cp_model.CpModel,
    is_selected,
    courses: list[CourseSchema],
    code_to_indices: dict[str, list[int]],
    request: RecommendRequestSchema,
):
    must_codes = {
        *request.must_codes,
        *(course.code for course in courses if course.id in set(request.must_ids)),
    }
    # 자리가 같은 과목들은 어느 과목이 어느 줄을 채우는지 따지지 않고 학점의 합으로만 센다
    chosen: defaultdict[tuple, list[tuple[int, object]]] = defaultdict(list)
    for code, indices in code_to_indices.items():
        selected = sum(is_selected[i] for i in indices)
        places = request.places.get(code, [])
        at = [selected]
        if len(places) != 1:
            # 두 트랙에 모두 있는 과목은 어느 트랙에 넣을지도 함께 정한다
            at = [model.NewBoolVar(f"{code}_at_{n}") for n in range(len(places))]
            if places or code not in must_codes:
                model.Add(sum(at) == selected)
        for place, var in zip(places, at):
            group = (tuple(place.lines), tuple(place.goals), code in must_codes)
            chosen[group].append((courses[indices[0]].credit, var))

    into_line: defaultdict[int, list] = defaultdict(list)
    into_goal: defaultdict[int, list] = defaultdict(list)
    for number, ((lines, goals, must), terms) in enumerate(chosen.items()):
        credit = sum(credit * var for credit, var in terms)
        flows = []
        for line in lines:
            var = model.NewIntVar(0, request.lines[line].credit, f"g{number}_l{line}")
            flows.append(var)
            into_line[line].append(var)
        model.Add(sum(flows) <= credit)
        # 꼭 넣을 과목이 아니면 줄을 채우는 것만 고른다. 마지막 과목이 조금 넘치는 것은 둔다
        if not must:
            model.Add(credit <= sum(flows) + max(credit for credit, _ in terms) - 1)
        # 어느 줄에도 들지 않고 넘친 학점은 요건을 메운 것으로 치지 않는다
        for goal in goals:
            into_goal[goal].extend(flows)
    for number, line in enumerate(request.lines):
        model.Add(sum(into_line[number]) <= line.credit)

    # 요건 하나는 부족한 만큼까지만 센다. 최대 학점보다 많이 메울 수는 없다
    cap = request.max_credit
    met = {"required": [], "major": [], "general": []}
    top = {"required": 0, "major": 0, "general": 0}
    for number, goal in enumerate(request.goals):
        limit = min(goal.credit, cap)
        var = model.NewIntVar(0, limit, f"goal{number}")
        model.Add(var <= sum(into_goal[number]))
        tier = "required" if goal.required else "major" if goal.major else "general"
        met[tier].append(var)
        top[tier] += limit

    used = sum(sum(into_line[number]) for number in range(len(request.lines)))
    filled = sum(
        sum(into_line[number])
        for number, line in enumerate(request.lines)
        if line.counted
    )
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
    # 과목은 적어도 1학점이라, 고른 강의 수는 최대 학점을 넘지 않는다
    all_grade_weight = cap + 1
    waste_weight = all_grade_weight * cap + cap + 1
    rest_weight = waste_weight * (cap + 1)
    major_weight = rest_weight * (top["general"] + 1)
    required_weight = major_weight * (top["major"] + 1)
    fill_weight = required_weight * (top["required"] + 1)

    return (
        fill_weight * filled
        + required_weight * sum(met["required"])
        + major_weight * sum(met["major"])
        + rest_weight * sum(met["general"])
        - waste_weight * (total - used)
        - all_grade_weight * all_grade
        + online
    ), filled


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
    # 시험 시간에도 그 자리에 있어야 하므로, 겹치는지 볼 때는 시험 시간도 함께 본다
    add_non_overlapping_schedule_constraint(
        model, is_selected, get_sessions_by_day(courses, with_exams=True)
    )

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

    combinations = [first]
    # 앞의 조합보다 덜 채우는 시간표는 다른 조합이 남아 있는 동안 받지 않는다
    strict, loose = base.clone(), base.clone()
    strict.model.Add(filled >= _filled_credit(base, filled, first, deadline))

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
    base: TimetableModel, filled, combination: list[int], deadline: float
) -> int:
    model = base.model.Clone()
    for i in combination:
        model.Add(base.is_selected[i] == 1)
    model.Maximize(filled)
    solver = run_solver(model, deadline)
    return round(solver.ObjectiveValue()) if solver else 0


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

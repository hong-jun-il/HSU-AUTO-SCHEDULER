import time
from collections import defaultdict
from dataclasses import dataclass
from ortools.sat.python import cp_model
from app.schemas.common.course_schema import CourseSchema
from app.schemas.common.constraints_schema import ConstraintsSchema
from app.schemas.common.enums import RequirementTypeEnum
from app.services.constraints import (
    add_pre_selected_course_constraint,
    add_max_credit_constraint,
    add_deduplicated_course_constraint,
    add_requirement_min_credit_constraint,
    add_daily_lecture_limit_constraint,
    add_non_overlapping_schedule_constraint,
)
from app.services.objective import get_priority_score, get_shape_penalty
from app.services.solution_builder import build_solution
from app.utils.get_sessions_by_day import get_sessions_by_day
from app.utils.group_same_time_sections import group_same_time_sections

# 과목 조합을 최대 몇 개까지 돌려줄지
MAX_COMBINATION_COUNT = 10
# 과목 조합 하나에서 분반 배치를 최대 몇 개까지 돌려줄지
MAX_ALTERNATIVE_COUNT = 5
# 전체 탐색 시간 제한(초)
TOTAL_TIME_LIMIT = 4.0
# 그중 1단계(과목 조합 찾기)가 쓸 수 있는 시간(초). 남은 시간은 2단계(분반 배치 찾기)가 쓴다
COMBINATION_TIME_LIMIT = 2.5


# 모델과, 모델을 풀 때 필요한 것들을 묶은 것
# 제약을 더한 복사본(with_model)을 만들어도 변수와 식은 그대로 쓸 수 있다
@dataclass(frozen=True)
class TimetableModel:
    model: cp_model.CpModel
    is_selected: list
    courses: list[CourseSchema]
    course_code_to_indices: dict[str, list[int]]
    priority_score: object  # 우선순위 1~3 (클수록 좋다)
    shape_penalty: object  # 우선순위 4 (작을수록 좋다)

    def clone(self):
        return TimetableModel(
            self.model.Clone(),
            self.is_selected,
            self.courses,
            self.course_code_to_indices,
            self.priority_score,
            self.shape_penalty,
        )


# 제약조건을 모두 넣은 모델을 만드는 함수
def build_model(
    courses: list[CourseSchema],
    pre_selected_courses: list[CourseSchema],
    constraints: ConstraintsSchema,
) -> TimetableModel:
    model = cp_model.CpModel()

    is_selected = [
        model.NewBoolVar(f"course{i}_is_selected") for i in range(len(courses))
    ]

    # 동일한 과목의 분반들을 인덱스 기준으로 묶은 dict
    course_code_to_indices: defaultdict[str, list[int]] = defaultdict(list)
    for idx, course in enumerate(courses):
        course_code_to_indices[course.code].append(idx)

    sessions_by_day = get_sessions_by_day(courses)

    add_pre_selected_course_constraint(
        courses, model, is_selected, pre_selected_courses
    )
    add_max_credit_constraint(courses, model, is_selected, constraints.max_credit)
    add_deduplicated_course_constraint(model, is_selected, course_code_to_indices)
    add_requirement_min_credit_constraint(
        courses,
        model,
        is_selected,
        RequirementTypeEnum.MAJOR_BASIC,
        constraints.major_basic,
    )
    add_requirement_min_credit_constraint(
        courses,
        model,
        is_selected,
        RequirementTypeEnum.MAJOR_REQUIRED,
        constraints.major_required,
    )
    add_requirement_min_credit_constraint(
        courses,
        model,
        is_selected,
        RequirementTypeEnum.MAJOR_ELECTIVE,
        constraints.major_elective,
    )
    add_daily_lecture_limit_constraint(
        model, is_selected, sessions_by_day, constraints.daily_lecture_limit
    )
    # 시험 시간에도 그 자리에 있어야 하므로, 겹치는지 볼 때는 시험 시간도 함께 본다
    add_non_overlapping_schedule_constraint(
        model, is_selected, get_sessions_by_day(courses, with_exams=True)
    )

    return TimetableModel(
        model=model,
        is_selected=is_selected,
        courses=courses,
        course_code_to_indices=course_code_to_indices,
        priority_score=get_priority_score(courses, is_selected, course_code_to_indices),
        shape_penalty=get_shape_penalty(
            model, is_selected, sessions_by_day, constraints.daily_lecture_limit
        ),
    )


# 남은 시간 안에서 모델을 한 번 푸는 함수. 해가 없거나 남은 시간이 없으면 None
def run_solver(model: cp_model.CpModel, deadline: float):
    remaining_time = deadline - time.perf_counter()

    if remaining_time <= 0:
        return None

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = remaining_time
    # 모델이 작아서 워커 하나가 가장 빠르고, 같은 입력에 같은 결과가 나온다
    solver.parameters.num_workers = 1

    status = solver.Solve(model)

    if status != cp_model.OPTIMAL and status != cp_model.FEASIBLE:
        return None

    return solver


# 가장 좋은 해 하나를 찾아 선택된 강의들의 인덱스를 돌려주는 함수
# 해가 없거나 남은 시간이 없으면 None
#
# 우선순위 1~3(학점, 전학년, 온라인)을 먼저 최대화하고, 그 값을 고정한 채 시간표 모양 벌점을 최소화한다
# 한 번에 가중치로 합쳐 푸는 것보다 이렇게 두 번에 나눠 푸는 쪽이 빨랐다
def solve(timetable_model: TimetableModel, deadline: float):
    is_selected = timetable_model.is_selected

    priority_model = timetable_model.model.Clone()
    priority_model.Maximize(timetable_model.priority_score)
    priority_solver = run_solver(priority_model, deadline)

    if priority_solver is None:
        return None

    shape_model = timetable_model.model.Clone()
    shape_model.Add(
        timetable_model.priority_score == round(priority_solver.ObjectiveValue())
    )
    shape_model.Minimize(timetable_model.shape_penalty)
    shape_solver = run_solver(shape_model, deadline)

    # 모양을 다듬을 시간이 없었다면 우선순위 1~3만 맞춘 해를 쓴다
    solver = shape_solver or priority_solver

    return [i for i, var in enumerate(is_selected) if solver.BooleanValue(var)]


# 1단계: 좋은 순서대로, 서로 다른 과목 조합을 찾는 함수
# 하나를 찾을 때마다 "그 조합에 없는 과목을 하나 이상 포함"하도록 막고 다시 푼다
# 이러면 같은 과목 조합(분반만 다른 것)과, 이미 찾은 조합에서 과목만 뺀 조합이 다시 나오지 않는다
def find_course_combinations(
    base_model: TimetableModel, deadline: float
) -> list[list[int]]:
    timetable_model = base_model.clone()
    is_selected = timetable_model.is_selected
    courses = timetable_model.courses
    combinations: list[list[int]] = []

    while len(combinations) < MAX_COMBINATION_COUNT:
        selected_indices = solve(timetable_model, deadline)

        if selected_indices is None:
            break

        combinations.append(selected_indices)

        selected_codes = {courses[i].code for i in selected_indices}
        not_selected_course_vars = [
            is_selected[i]
            for code, indices in timetable_model.course_code_to_indices.items()
            if code not in selected_codes
            for i in indices
        ]

        # 모든 과목을 다 골랐다면 더 찾을 조합이 없다
        if not not_selected_course_vars:
            break

        timetable_model.model.AddBoolOr(not_selected_course_vars)

    return combinations


# 2단계: 과목 조합마다 과목을 고정하고, 좋은 순서대로 분반 배치를 찾는 함수
# 1단계에서 찾은 배치가 그 조합의 첫 번째 배치이고, 똑같은 배치만 막으면서 다시 푼다
# 시간이 모자랄 때 앞 조합만 대안이 채워지지 않도록, 조합들을 돌아가면서 하나씩 찾는다
def find_section_alternatives(
    base_model: TimetableModel, combinations: list[list[int]], deadline: float
) -> list[list[list[int]]]:
    is_selected = base_model.is_selected
    courses = base_model.courses
    course_code_to_indices = base_model.course_code_to_indices

    alternatives_by_combination = [[combination] for combination in combinations]
    timetable_models: list[TimetableModel | None] = []

    def forbid_same_arrangement(model: cp_model.CpModel, selected_indices: list[int]):
        model.AddBoolOr(is_selected[i].Not() for i in selected_indices)

    for combination in combinations:
        selected_codes = {courses[i].code for i in combination}

        # 분반이 하나씩뿐인 과목들이면 다른 배치가 없다
        if all(len(course_code_to_indices[code]) == 1 for code in selected_codes):
            timetable_models.append(None)
            continue

        timetable_model = base_model.clone()

        for code, indices in course_code_to_indices.items():
            if code in selected_codes:
                timetable_model.model.AddExactlyOne(is_selected[i] for i in indices)
            else:
                for i in indices:
                    timetable_model.model.Add(is_selected[i] == 0)

        forbid_same_arrangement(timetable_model.model, combination)
        timetable_models.append(timetable_model)

    for _ in range(MAX_ALTERNATIVE_COUNT - 1):
        for combination_index, timetable_model in enumerate(timetable_models):
            if timetable_model is None:
                continue

            selected_indices = solve(timetable_model, deadline)

            # 더 이상 다른 배치가 없거나 시간이 끝났다
            if selected_indices is None:
                timetable_models[combination_index] = None
                continue

            alternatives_by_combination[combination_index].append(selected_indices)
            forbid_same_arrangement(timetable_model.model, selected_indices)

    return alternatives_by_combination


def HSU_AUTO_SCHEDULER_CP_SAT(
    filtered_data: list[CourseSchema],
    pre_selected_courses: list[CourseSchema],
    constraints: ConstraintsSchema,
):
    start_time = time.perf_counter()

    # 과목과 수업 시간이 같은 분반은 대표 하나만 솔버에 넣는다
    courses, same_time_sections = group_same_time_sections(
        filtered_data, pre_selected_courses
    )

    timetable_model = build_model(courses, pre_selected_courses, constraints)

    combinations = find_course_combinations(
        timetable_model, start_time + COMBINATION_TIME_LIMIT
    )

    alternatives_by_combination = find_section_alternatives(
        timetable_model, combinations, start_time + TOTAL_TIME_LIMIT
    )

    # 과목 조합 순서대로, 그 안에서는 분반 배치 순서대로 담는다
    solutions = []

    for combination_index, alternatives in enumerate(alternatives_by_combination):
        for alternative_index, selected_indices in enumerate(alternatives):
            solutions.append(
                build_solution(
                    selected_courses=[courses[i] for i in selected_indices],
                    same_time_sections=same_time_sections,
                    solution_index=len(solutions) + 1,
                    combination_index=combination_index + 1,
                    alternative_index=alternative_index + 1,
                    alternative_count=len(alternatives),
                )
            )

    if len(solutions) == 0:
        print("해가 존재하지 않음")
    else:
        print(
            f"과목 조합: {len(combinations)}개 총 해의 개수: {len(solutions)} 총 탐색 시간: {time.perf_counter() - start_time:.3f}초"
        )

    return {
        "total_solution_count": len(solutions),
        "total_combination_count": len(combinations),
        "solutions": solutions,
    }

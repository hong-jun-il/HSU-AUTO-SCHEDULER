from ortools.sat.python import cp_model
from app.schemas.common.course_schema import CourseSchema
from app.schemas.common.enums import RequirementTypeEnum, WeekdayEnum

# 요일별 (강의 인덱스, 시작, 끝) 목록. get_sessions_by_day의 결과
SessionsByDayType = dict[WeekdayEnum, list[tuple[int, int, int]]]


# 미리 선택한 강의들을 해의 선택된 강의에 추가하는 제약조건 함수
def add_pre_selected_course_constraint(
    courses: list[CourseSchema],
    model: cp_model.CpModel,
    is_selected,
    pre_selected_courses: list[CourseSchema],
):
    pre_selected_courses_ids_set = set(
        [pre_selected_course.id for pre_selected_course in pre_selected_courses]
    )

    for idx, course in enumerate(courses):
        if course.id in pre_selected_courses_ids_set:
            model.Add(is_selected[idx] == 1)


# 최대 학점 제한하는 제약조건 추가 함수
def add_max_credit_constraint(
    courses: list[CourseSchema], model: cp_model.CpModel, is_selected, max_credit: int
):
    total_credit = sum(course.credit * cur for course, cur in zip(courses, is_selected))

    # 최대 학점 제한
    model.Add(total_credit <= max_credit)
    # 0학점짜리 시간표는 해로 치지 않는다
    model.Add(total_credit > 0)


# 과목의 코드를 기준으로 중복을 제거하는 제약조건 추가 함수
# 같은 과목의 분반은 많아야 하나만 고른다
def add_deduplicated_course_constraint(
    model: cp_model.CpModel, is_selected, course_code_to_indices: dict[str, list[int]]
):
    for indices in course_code_to_indices.values():
        model.AddAtMostOne(is_selected[i] for i in indices)


# 사용자가 입력한 이수 구분(전기/전필/전선)별 최소 학점을 보장하는 제약조건 추가 함수
def add_requirement_min_credit_constraint(
    courses: list[CourseSchema],
    model: cp_model.CpModel,
    is_selected,
    requirement_type: RequirementTypeEnum,
    min_credit: int,
):
    if min_credit <= 0:
        return

    model.Add(
        sum(
            course.credit * cur
            for course, cur in zip(courses, is_selected)
            if requirement_type in course.requirement_types
        )
        >= min_credit
    )


# 하루 최대 강의수를 제한하는 제약조건 추가 함수
def add_daily_lecture_limit_constraint(
    model: cp_model.CpModel,
    is_selected,
    sessions_by_day: SessionsByDayType,
    daily_lecture_limit: int,
):
    for sessions in sessions_by_day.values():
        # 같은 요일에 수업이 두 번 있는 강의도 한 번만 센다
        indices = sorted({course_index for course_index, _, _ in sessions})

        model.Add(sum(is_selected[i] for i in indices) <= daily_lecture_limit)


# 강의 시간표 겹침을 방지하는 제약조건 추가 함수
# 수업 한 번을 "그 강의를 골랐을 때만 존재하는 구간"으로 만들고, 요일마다 구간끼리 겹치지 않게 한다
def add_non_overlapping_schedule_constraint(
    model: cp_model.CpModel, is_selected, sessions_by_day: SessionsByDayType
):
    for day, sessions in sessions_by_day.items():
        intervals = [
            model.NewOptionalFixedSizeIntervalVar(
                start_time,
                end_time - start_time,
                is_selected[course_index],
                f"{day.value}_course{course_index}_{start_time}",
            )
            for course_index, start_time, end_time in sessions
        ]

        model.AddNoOverlap(intervals)

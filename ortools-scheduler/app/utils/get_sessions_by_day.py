from collections import defaultdict
from app.schemas.common.course_schema import CourseSchema
from app.schemas.common.enums import WeekdayEnum


# 강의 하나의 수업 시간을 요일별 (시작, 끝) 목록으로 묶는 함수
# 같은 요일에 수업이 두 번 있는 강의가 있어서(예: 토 13~14시, 14~15시) 요일마다 목록으로 돌려준다
# 같은 요일 안에서 겹치거나 맞닿은 시간은 하나로 합친다
# 시험 시간은 매주 있는 수업이 아니라서 with_exams일 때만 넣는다
def get_course_sessions_by_day(
    course: CourseSchema,
    with_exams: bool = False,
) -> dict[WeekdayEnum, list[tuple[int, int]]]:
    times_by_day: defaultdict[WeekdayEnum, list[tuple[int, int]]] = defaultdict(list)

    for offline_schedule in course.offline_schedules:
        if offline_schedule.is_exam and not with_exams:
            continue

        times_by_day[offline_schedule.day].append(
            (offline_schedule.start_time, offline_schedule.end_time)
        )

    sessions_by_day: dict[WeekdayEnum, list[tuple[int, int]]] = {}

    for day, times in times_by_day.items():
        merged: list[tuple[int, int]] = []

        for start_time, end_time in sorted(times):
            if merged and start_time <= merged[-1][1]:
                merged[-1] = (merged[-1][0], max(merged[-1][1], end_time))
            else:
                merged.append((start_time, end_time))

        sessions_by_day[day] = merged

    return sessions_by_day


# 강의 목록 전체의 수업 시간을 요일별 (강의 인덱스, 시작, 끝) 목록으로 묶는 함수
def get_sessions_by_day(
    courses: list[CourseSchema],
    with_exams: bool = False,
) -> dict[WeekdayEnum, list[tuple[int, int, int]]]:
    sessions_by_day: defaultdict[WeekdayEnum, list[tuple[int, int, int]]] = defaultdict(
        list
    )

    for course_index, course in enumerate(courses):
        for day, sessions in get_course_sessions_by_day(
            course, with_exams
        ).items():
            for start_time, end_time in sessions:
                sessions_by_day[day].append((course_index, start_time, end_time))

    return dict(sessions_by_day)

from app.schemas.common.course_schema import CourseSchema
from app.utils.get_sessions_by_day import get_sessions_by_day


# 요일마다 수업 사이에 비는 시간(분)을 모두 더하는 함수
def get_total_course_gap(courses: list[CourseSchema]):
    total_course_gap = 0

    for sessions in get_sessions_by_day(courses).values():
        sessions.sort(key=lambda session: session[1])

        for (_, _, cur_end_time), (_, next_start_time, _) in zip(
            sessions, sessions[1:]
        ):
            total_course_gap += max(0, next_start_time - cur_end_time)

    return total_course_gap

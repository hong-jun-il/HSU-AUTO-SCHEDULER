from app.schemas.common.course_schema import CourseSchema


# 같은 과목이면서 수업 시간과 수업 방식까지 같은 분반을 하나로 묶는 함수
# 이런 분반들은 시간표 모양이 똑같아서 솔버에는 대표 하나만 넣고,
# 나머지는 결과에 "같은 시간 다른 분반"으로 붙여 준다
# 미리 선택한 강의는 반드시 대표가 되도록 먼저 넣는다
def group_same_time_sections(
    courses: list[CourseSchema], pre_selected_courses: list[CourseSchema]
) -> tuple[list[CourseSchema], dict[str, list[CourseSchema]]]:
    pre_selected_ids = {course.id for course in pre_selected_courses}

    representatives: dict[tuple, CourseSchema] = {}
    same_time_sections: dict[str, list[CourseSchema]] = {}

    ordered_courses = sorted(
        courses, key=lambda course: course.id not in pre_selected_ids
    )

    for course in ordered_courses:
        key = (
            course.code,
            course.delivery_method,
            frozenset(
                (
                    offline_schedule.day,
                    offline_schedule.start_time,
                    offline_schedule.end_time,
                    offline_schedule.is_exam,
                )
                for offline_schedule in course.offline_schedules
            ),
        )

        # 미리 선택한 강의끼리는 묶지 않는다
        if key in representatives and course.id not in pre_selected_ids:
            same_time_sections[representatives[key].id].append(course)
        else:
            representatives.setdefault(key, course)
            same_time_sections.setdefault(course.id, [])

    representative_ids = set(same_time_sections)

    # 솔버에 넣는 순서는 원래 받은 순서를 유지한다
    return (
        [course for course in courses if course.id in representative_ids],
        same_time_sections,
    )

from app.schemas.common.course_schema import CourseSchema
from app.schemas.common.solution_schema import SameTimeSectionSchema, SolutionSchema
from app.schemas.common.enums import DeliveryMethodEnum, RequirementTypeEnum
from app.utils.group_courses_by_day import group_courses_by_day
from app.utils.get_total_course_gap import get_total_course_gap
from app.utils.get_no_class_days import get_no_class_days


# 이수 구분에 해당하는 강의들의 학점 합
# 제약조건(add_requirement_min_credit_constraint)과 같은 기준으로 센다
def get_requirement_credit(
    courses: list[CourseSchema], requirement_type: RequirementTypeEnum
):
    return sum(
        course.credit
        for course in courses
        if requirement_type in course.requirement_types
    )


# 솔버가 고른 강의들로 응답에 담을 해 하나를 만드는 함수
def build_solution(
    selected_courses: list[CourseSchema],
    same_time_sections: dict[str, list[CourseSchema]],
    solution_index: int,
    combination_index: int,
    alternative_index: int,
    alternative_count: int,
) -> SolutionSchema:
    # 현재 해의 총 온라인 강의 개수
    total_online_course_count = sum(
        1
        for selected_course in selected_courses
        if selected_course.delivery_method == DeliveryMethodEnum.ONLINE
    )

    return SolutionSchema(
        solution_index=solution_index,
        combination_index=combination_index,
        alternative_index=alternative_index,
        alternative_count=alternative_count,
        total_credit=sum(
            selected_course.credit for selected_course in selected_courses
        ),
        total_major_basic_credit=get_requirement_credit(
            selected_courses, RequirementTypeEnum.MAJOR_BASIC
        ),
        total_major_required_credit=get_requirement_credit(
            selected_courses, RequirementTypeEnum.MAJOR_REQUIRED
        ),
        total_major_elective_credit=get_requirement_credit(
            selected_courses, RequirementTypeEnum.MAJOR_ELECTIVE
        ),
        total_course_gap=get_total_course_gap(selected_courses),
        total_offline_course_count=len(selected_courses) - total_online_course_count,
        total_online_course_count=total_online_course_count,
        no_class_days=get_no_class_days(group_courses_by_day(selected_courses)),
        selected_courses=selected_courses,
        same_time_sections={
            selected_course.id: [
                SameTimeSectionSchema(
                    id=section.id,
                    section=section.section,
                    professors=section.professors,
                )
                for section in same_time_sections[selected_course.id]
            ]
            for selected_course in selected_courses
            if same_time_sections.get(selected_course.id)
        },
    )

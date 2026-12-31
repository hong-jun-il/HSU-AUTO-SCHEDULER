from dataclasses import dataclass
from ortools.sat.python import cp_model
from app.schemas.common.course_schema import CourseSchema
from app.schemas.common.enums import DeliveryMethodEnum
from app.services.constraints import SessionsByDayType

# 이 시각(분)보다 먼저 시작하는 수업이 있는 날을 "이른 수업이 있는 날"로 본다
EARLY_CLASS_BEFORE = 10 * 60
# 하루 수업 시간(분)이 이 값을 넘으면 넘는 만큼 벌점을 준다
# 학교 가는 날과 공강만 줄이다 보면 하루에 7~9시간씩 쉬지 않고 듣는 시간표가 나오기 때문이다
DAILY_CLASS_MINUTES_LIMIT = 6 * 60

# 추천 우선순위는 예전 정렬 기준을 그대로 따른다
#   1. 총 학점이 많을수록
#   2. 전학년 강의가 적을수록
#   3. 온라인 강의가 많을수록
#   4. 시간표 모양이 좋을수록 (학교 가는 날, 수업 사이 공강, 이른 수업, 하루에 몰린 수업을 벌점으로 합산)
#
# 1~3은 get_priority_score, 4는 get_shape_penalty가 식으로 만들어 주고,
# CP_SAT.py의 solve가 1~3을 먼저 최대화한 뒤 그 값을 고정하고 4를 최소화한다


# 시간표 모양에 매기는 벌점. 단위는 "공강 1분"이다
# 예) class_day=180 이면 학교 가는 날 하루를 공강 3시간과 같은 부담으로 본다
@dataclass(frozen=True)
class TimetableShapeWeights:
    idle_minute: int = 1  # 수업 사이에 비는 1분
    class_day: int = 180  # 학교 가는 날 하루
    early_class_day: int = 60  # 이른 수업이 있는 날 하루
    overload_minute: int = 2  # 하루 수업이 DAILY_CLASS_MINUTES_LIMIT을 넘는 1분


# 우선순위 1~3(학점, 전학년 강의 수, 온라인 강의 수)을 하나의 점수 식으로 만드는 함수. 클수록 좋다
# 위 순위가 아래 순위에 절대 뒤집히지 않도록,
# 윗 순위의 가중치를 "아래 순위들이 낼 수 있는 값의 최대 합 + 1"로 잡는다
def get_priority_score(
    courses: list[CourseSchema],
    is_selected,
    course_code_to_indices: dict[str, list[int]],
):
    online_indices = [
        i
        for i, course in enumerate(courses)
        if course.delivery_method == DeliveryMethodEnum.ONLINE
    ]
    all_grade_indices = [i for i, course in enumerate(courses) if 0 in course.grades]

    # 한 과목에서 분반 하나만 고르므로 강의 수의 최댓값은 과목 수다
    def count_upper_bound(indices: list[int]):
        codes_of_indices = {courses[i].code for i in indices}
        return sum(1 for code in course_code_to_indices if code in codes_of_indices)

    online_weight = 1
    all_grade_weight = online_weight * count_upper_bound(online_indices) + 1
    credit_weight = (
        all_grade_weight * count_upper_bound(all_grade_indices)
        + online_weight * count_upper_bound(online_indices)
        + 1
    )

    return (
        credit_weight
        * sum(course.credit * cur for course, cur in zip(courses, is_selected))
        - all_grade_weight * sum(is_selected[i] for i in all_grade_indices)
        + online_weight * sum(is_selected[i] for i in online_indices)
    )


# 우선순위 4(시간표 모양)의 벌점 식을 만드는 함수. 작을수록 좋다
# 벌점 계산에 필요한 변수와 제약을 모델에 추가한다
def get_shape_penalty(
    model: cp_model.CpModel,
    is_selected,
    sessions_by_day: SessionsByDayType,
    daily_lecture_limit: int,
    weights: TimetableShapeWeights = TimetableShapeWeights(),
):
    shape_penalty = 0

    for day, sessions in sessions_by_day.items():
        indices = sorted({course_index for course_index, _, _ in sessions})
        earliest = min(start_time for _, start_time, _ in sessions)
        latest = max(end_time for _, _, end_time in sessions)

        # 그 요일에 수업이 하나라도 있으면 1, 없으면 0
        has_class = model.NewBoolVar(f"{day.value}_has_class")
        for i in indices:
            model.AddImplication(is_selected[i], has_class)
        model.AddBoolOr([is_selected[i] for i in indices] + [has_class.Not()])

        # 공강 = (마지막 수업 끝 - 첫 수업 시작) - 그날 수업 시간의 합
        #
        # 첫 수업 시작과 마지막 수업 끝을 정수 변수로 두면 풀이가 몇 배 느려서, 0/1 변수의 합으로 표현한다
        #   started_by = 그 시각 이전에 시작하는 수업을 골랐으면 1
        #   (latest - 첫 수업 시작) = Σ (다음 시작 시각 - 그 시각) × started_by
        # 마지막 수업 끝도 같은 방식으로 뒤에서부터 센다
        # 벌점을 줄이는 방향으로 풀기 때문에 "골랐으면 1"만 걸어 두면 나머지는 저절로 0이 된다
        start_times = sorted({start_time for _, start_time, _ in sessions})
        latest_minus_first_start = 0

        for n, boundary in enumerate(start_times):
            # 가장 늦은 시작 시각 이전에 시작하는 수업 = 그날 수업 전부
            if n == len(start_times) - 1:
                latest_minus_first_start += (latest - boundary) * has_class
                continue

            started_by = model.NewBoolVar(f"{day.value}_started_by_{boundary}")
            for course_index, start_time, _ in sessions:
                if start_time <= boundary:
                    model.AddImplication(is_selected[course_index], started_by)

            latest_minus_first_start += (start_times[n + 1] - boundary) * started_by

        end_times = sorted({end_time for _, _, end_time in sessions}, reverse=True)
        last_end_minus_earliest = 0

        for n, boundary in enumerate(end_times):
            if n == len(end_times) - 1:
                last_end_minus_earliest += (boundary - earliest) * has_class
                continue

            ended_after = model.NewBoolVar(f"{day.value}_ended_after_{boundary}")
            for course_index, _, end_time in sessions:
                if end_time >= boundary:
                    model.AddImplication(is_selected[course_index], ended_after)

            last_end_minus_earliest += (boundary - end_times[n + 1]) * ended_after

        # 수업이 없는 날은 세 항이 모두 0이라 공강도 0이 된다
        idle_minutes = (
            latest_minus_first_start
            + last_end_minus_earliest
            - (latest - earliest) * has_class
        ) - sum(
            (end_time - start_time) * is_selected[course_index]
            for course_index, start_time, end_time in sessions
        )

        shape_penalty += (
            weights.class_day * has_class + weights.idle_minute * idle_minutes
        )

        early_indices = sorted(
            {
                course_index
                for course_index, start_time, _ in sessions
                if start_time < EARLY_CLASS_BEFORE
            }
        )

        if early_indices:
            has_early_class = model.NewBoolVar(f"{day.value}_has_early_class")
            for i in early_indices:
                model.AddImplication(is_selected[i], has_early_class)

            shape_penalty += weights.early_class_day * has_early_class

        # 그 요일의 수업을 하루 최대 강의수만큼 가장 긴 것부터 골라도 한도를 넘지 않으면 볼 필요가 없다
        longest_minutes_by_course: dict[int, int] = {}
        for course_index, start_time, end_time in sessions:
            longest_minutes_by_course[course_index] = (
                longest_minutes_by_course.get(course_index, 0) + end_time - start_time
            )
        max_class_minutes = sum(
            sorted(longest_minutes_by_course.values(), reverse=True)[
                :daily_lecture_limit
            ]
        )

        if max_class_minutes > DAILY_CLASS_MINUTES_LIMIT:
            overload_minutes = model.NewIntVar(
                0,
                max_class_minutes - DAILY_CLASS_MINUTES_LIMIT,
                f"{day.value}_overload_minutes",
            )
            model.Add(
                overload_minutes
                >= sum(
                    (end_time - start_time) * is_selected[course_index]
                    for course_index, start_time, end_time in sessions
                )
                - DAILY_CLASS_MINUTES_LIMIT
            )

            shape_penalty += weights.overload_minute * overload_minutes

    return shape_penalty

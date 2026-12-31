"""종정시에서 읽은 학생. 요청을 처리하는 동안에만 있다. 남기는 것은 백엔드(NestJS)가 정한다."""

from typing import Literal

from pydantic import BaseModel, Field

Category = Literal["교필", "선필교", "일교", "전기", "전필", "전선", "일선"]
MAJOR_CATEGORIES = ("전기", "전필", "전선")


class TakenCourse(BaseModel):
    code: str | None
    name: str
    credits: float
    grade: str | None = None
    category: Category
    slot: int | None = None  # 귀속 트랙 (1, 2). 종정시 기록을 그대로 둔다
    liberal_group: Literal["basic", "selective", "free"] | None = None
    liberal_area: str | None = None
    taken_year: int
    taken_term: int
    state: Literal["done", "in_progress"] = "done"
    # 이미 학점을 받은 과목을 다시 듣는 중이다 (새로 느는 학점이 없어 credits가 0이다)
    retake: bool = False


class EnrolledLecture(BaseModel):
    code: str | None
    section: str | None
    name: str


class EnrolledTerm(BaseModel):
    """수강신청서에 적힌 그대로의 이번 학기 강의. 성적이 나와 이수한 것이 된 과목도 남아 있다."""

    semester: str  # 예: 2026-2
    lectures: list[EnrolledLecture]


class Program(BaseModel):
    type: Literal["conv1", "conv2", "intensive"] = "conv1"
    track1: str | None = None
    track2: str | None = None
    status: Literal["confirmed", "none"] = "none"


class Student(BaseModel):
    id: str
    name: str
    cohort: int
    admission_unit_id: str
    day_night: str = "주간"
    year: int  # 지금 다니는(또는 곧 시작할) 학년
    term: int
    calendar_year: int
    calendar_term: int
    program: Program
    points: int = 0
    courses: list[TakenCourse] = Field(default_factory=list)
    enrolled: EnrolledTerm | None = None
    # 학점을 받지 못한(F, NP) 과목의 학점. 키는 "달력연도-학기"다
    failed_credits: dict[str, float] = Field(default_factory=dict)
    # 그 가운데 F만. 평점에 0점으로 들어간다 (NP는 평점에 들어가지 않는다)
    f_credits: dict[str, float] = Field(default_factory=dict)

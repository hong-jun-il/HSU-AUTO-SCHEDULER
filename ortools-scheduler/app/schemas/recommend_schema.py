from pydantic import BaseModel, Field
from app.schemas.common.course_schema import CourseSchema


class FillLineSchema(BaseModel):
    """서로 겹치지 않게 나눈 채울 학점. 과목의 1학점은 한 줄에만 들어간다."""

    credit: int = Field(..., description="이 줄에 채울 학점", gt=0)
    counted: bool = Field(
        True,
        description="채운 만큼 졸업까지 남은 학점이 주는지. 아니면 넣을 수는 있지만 준 것으로 치지 않는다",
    )


class GoalSchema(BaseModel):
    """먼저 채울 요건. 줄과 달리 겹쳐 센다: 전필은 "전필"과 "그 트랙의 전공" 둘 다에 든다."""

    credit: int = Field(..., description="부족한 학점", gt=0)
    major: bool = Field(..., description="전공의 요건인지. 전공을 교양보다 먼저 채운다")
    required: bool = Field(
        False,
        description="정해진 과목으로만 채우는 요건인지 (전공기초, 전공필수, 교양필수). 가장 먼저 채운다",
    )


class PlaceSchema(BaseModel):
    """과목을 넣을 수 있는 자리 하나 (트랙 하나 또는 교양)."""

    lines: list[int] = Field(..., description="채울 수 있는 줄의 번호", min_length=1)
    goals: list[int] = Field(default_factory=list, description="채우는 요건의 번호")


class RecommendRequestSchema(BaseModel):
    courses: list[CourseSchema] = Field(..., description="고를 수 있는 분반들")
    must_ids: list[str] = Field(default_factory=list, description="꼭 넣을 분반 ID")
    must_codes: list[str] = Field(default_factory=list, description="꼭 넣을 과목 코드")
    lines: list[FillLineSchema] = Field(..., description="채울 학점의 줄")
    goals: list[GoalSchema] = Field(default_factory=list, description="먼저 채울 요건")
    places: dict[str, list[PlaceSchema]] = Field(
        ..., description="과목 코드마다 넣을 수 있는 자리. 이 가운데 하나에만 넣는다"
    )
    max_credit: int = Field(..., description="최대 학점", gt=0)
    daily_lecture_limit: int = Field(..., description="하루 최대 강의 제한", gt=0)

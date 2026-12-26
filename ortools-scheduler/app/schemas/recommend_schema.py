from pydantic import BaseModel, Field
from app.schemas.common.course_schema import CourseSchema


class FillLineSchema(BaseModel):
    credit: int = Field(..., description="이 줄에 채울 학점", gt=0)
    weight: int = Field(..., description="먼저 채울 정도 (클수록 먼저)", ge=0)


class RecommendRequestSchema(BaseModel):
    courses: list[CourseSchema] = Field(..., description="고를 수 있는 분반들")
    must_ids: list[str] = Field(default_factory=list, description="꼭 넣을 분반 ID")
    must_codes: list[str] = Field(default_factory=list, description="꼭 넣을 과목 코드")
    lines: list[FillLineSchema] = Field(..., description="채울 학점의 줄")
    eligible: dict[str, list[int]] = Field(
        ..., description="과목 코드마다 채울 수 있는 줄의 번호"
    )
    max_credit: int = Field(..., description="최대 학점", gt=0)
    daily_lecture_limit: int = Field(..., description="하루 최대 강의 제한", gt=0)

from pydantic import BaseModel, Field
from app.schemas.common.enums import WeekdayEnum

# 100% 온라인 강의가 모여서 시험만 보는 시간. 학교 자료에 장소 대신 이렇게 적혀 온다
EXAM_PLACE = "시험시간"


class OfflineScheduleSchema(BaseModel):
    id: str = Field(..., description="오프라인 스케줄 ID")
    day: WeekdayEnum = Field(..., description="요일")
    start_time: int = Field(..., description="시작 시간")
    end_time: int = Field(..., description="종료 시간")
    place: str = Field(..., description="장소")

    @property
    def is_exam(self) -> bool:
        """매주 있는 수업이 아니라 시험을 보는 시간인지"""
        return self.place == EXAM_PLACE

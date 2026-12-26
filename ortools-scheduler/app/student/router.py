"""종정시에서 이수내역 불러오기. 여기서는 아무것도 저장하지 않고, 비밀번호와 학번은 응답과 로그에 남기지 않는다."""

import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, SecretStr

from app.student import portal
from app.student.catalog import get_catalog
from app.student.record import build_profile, build_record

log = logging.getLogger("uvicorn.error")
router = APIRouter(prefix="/student")


class ImportRequest(BaseModel):
    id: str = Field(pattern=r"^\d{5,10}$")
    password: SecretStr = Field(min_length=1, max_length=100)


@router.post("/import")
def import_record(body: ImportRequest):
    catalog = get_catalog()
    try:
        student = portal.fetch(body.id, body.password.get_secret_value(), catalog)
        return {
            "profile": build_profile(student, catalog),
            "record": build_record(student, catalog),
        }
    except portal.LoginFailed:
        raise HTTPException(401, "LOGIN_FAILED") from None
    except portal.Unsupported:
        raise HTTPException(422, "UNSUPPORTED") from None
    except portal.PortalError as error:
        # 오류 문구에는 화면 이름만 들어 있다. 받은 값은 적지 않는다
        log.warning("종정시 읽기 실패: %s", type(error).__name__)
        raise HTTPException(502, "PORTAL_ERROR") from None
    except Exception as error:  # noqa: BLE001  화면이 바뀌면 어디서든 날 수 있다
        log.error("이수내역 정리 실패: %s", type(error).__name__)
        raise HTTPException(502, "PORTAL_ERROR") from None

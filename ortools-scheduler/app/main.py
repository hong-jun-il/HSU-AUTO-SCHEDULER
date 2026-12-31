from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from app.schemas.common.CP_SAT_request_schema import CPSATRequestSchema
from app.schemas.recommend_schema import RecommendRequestSchema
from app.services.CP_SAT import HSU_AUTO_SCHEDULER_CP_SAT
from app.services.recommend import recommend
from app.student.catalog import CatalogUnavailable
from app.student.router import router as student_router

app = FastAPI()
app.include_router(student_router)


@app.exception_handler(RequestValidationError)
async def invalid_request(_: Request, error: RequestValidationError):
    """기본 응답은 받은 값을 그대로 되돌려 준다. 비밀번호가 섞일 수 있어 위치와 이유만 준다."""
    return JSONResponse(
        status_code=422,
        content={
            "detail": [{"loc": e["loc"], "msg": e["msg"]} for e in error.errors()]
        },
    )


@app.exception_handler(CatalogUnavailable)
async def catalog_unavailable(_: Request, __: CatalogUnavailable):
    return JSONResponse(status_code=503, content={"detail": "CATALOG_UNAVAILABLE"})


@app.post("/cp-sat")
def cp_sat(cp_sat_request: CPSATRequestSchema):
    filtered_data = cp_sat_request.filtered_data
    pre_selected_courses = cp_sat_request.pre_selected_courses
    constraints = cp_sat_request.constraints

    reseponse_data = HSU_AUTO_SCHEDULER_CP_SAT(
        filtered_data, pre_selected_courses, constraints
    )
    return reseponse_data


@app.post("/recommend")
def recommend_timetables(request: RecommendRequestSchema):
    return recommend(request)

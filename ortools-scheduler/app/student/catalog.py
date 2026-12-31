"""졸업요건 판정에 쓰는 기준 자료. DB의 graduation_ 표에 있고(sql/ddl_v2/11번), 트랙과 소속의 목록만 data/에 있다."""

import copy
import json
import logging
import re
import threading
import time
from pathlib import Path
from typing import Any

from app.student.catalog_db import Tables, read_tables

log = logging.getLogger("uvicorn.error")

UNITS = Path(__file__).resolve().parent / "data" / "units.json"
# DB를 다시 읽는 간격(초). DB를 고치면 이 안에 바뀐다
REFRESH = 60
CATEGORY_KO = {"basic": "전기", "required": "전필", "elective": "전선"}
# 백엔드와 화면이 쓰는 이수구분 이름
REQUIREMENT_TYPE = {
    "basic": "MAJOR_BASIC",
    "required": "MAJOR_REQUIRED",
    "elective": "MAJOR_ELECTIVE",
}
CATEGORY = {name: category for category, name in REQUIREMENT_TYPE.items()}


def norm(name: str) -> str:
    return re.sub(r"[\sㆍ·・]", "", name)


def _index(rows: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """과목코드와 이름으로 편성표의 과목을 찾는 표. 두 번 올라 있으면 앞의 것을 쓴다."""
    out: dict[str, dict[str, Any]] = {}
    for r in rows:
        for key in (r["code"], norm(r["name"])):
            if key:
                out.setdefault(key, r)
    return out


def _rules(rows: list[dict[str, Any]]) -> dict[str, Any]:
    """graduation_rule의 줄들을 하나로 모은다."""
    values = {row["name"]: json.loads(row["value"]) for row in rows}

    def those(prefix: str) -> dict[str, Any]:
        return {k.removeprefix(prefix): v for k, v in values.items() if k.startswith(prefix)}

    rules = {
        "common": values["common"],
        "options": values["options"],
        "liberal_areas": values["liberal_areas"],
        "program_types": those("program_"),
        "liberal": [v for k, v in those("liberal_").items() if k != "areas"],
    }
    # 판정할 때 셈하는 값은 숫자여야 한다
    numbers = [rules["common"][k] for k in ("total_credits", "points", "min_gpa", "max_credits_per_term")]
    numbers += [rules["common"]["honor_extra"][k] for k in ("credits", "min_gpa", "min_credits")]
    for kind in ("conv1", "conv2", "intensive"):
        for part in rules["program_types"][kind]["parts"]:
            numbers += [part[k] for k in ("slot", "basic", "required", "subtotal")]
            numbers += part.get("required_by_track", {}).values()
    for rule in rules["liberal"]:
        numbers += [rule[k] for k in ("cohort_from", "basic", "selective", "areas", "total")]
        numbers += [rule["cohort_to"] or 0]
    if not all(isinstance(n, (int, float)) for n in numbers):
        raise ValueError("graduation_rule에 숫자가 아닌 학점이 있다")
    return rules


class Catalog:
    def __init__(self, tables: Tables) -> None:
        """표에 빠지거나 잘못 적힌 것이 있으면 예외가 난다. 그러면 전에 읽은 것을 계속 쓴다 (get_catalog)."""
        raw = json.loads(UNITS.read_text(encoding="utf-8"))
        self.units: dict[str, dict] = {u["id"]: u for u in raw["units"]}
        self.admission_units: dict[str, dict] = {
            a["id"]: a for a in raw["admission_units"]
        }
        self.rules = _rules(tables["rules"])
        self.certification = {
            self._known(row["track"]): {
                "min": row["min_count"],
                "options": json.loads(row["options"]),
                "source": row["source"],
                **({"also": json.loads(row["also"])} if row["also"] else {}),
            }
            for row in tables["certifications"]
        }
        self.curriculum: dict[str, list[dict[str, Any]]] = {}
        for row in tables["courses"]:
            self.curriculum.setdefault(self._known(row["track"]), []).append(
                {
                    "code": row["code"],
                    "name": row["name"],
                    "category": CATEGORY[row["category"]],
                    "year": row["grade"],
                    "semester": row["term"],
                    "cohort_from": row["cohort_from"],
                    "cohort_to": row["cohort_to"],
                }
            )
        if not self.curriculum:
            raise ValueError("graduation_course가 비어 있다")
        self._index = {uid: _index(rows) for uid, rows in self.curriculum.items()}

    def _known(self, track: str) -> str:
        """표에 적힌 트랙의 id. 이름을 잘못 적은 줄이 소리 없이 빠지지 않게 한다."""
        unit_id = self._unit_of(track)
        if not unit_id:
            raise ValueError(f"모르는 트랙: {track}")
        return unit_id

    def unit_name(self, unit_id: str | None) -> str | None:
        return self.units[unit_id]["name"] if unit_id else None

    def lookup(self, unit_id: str | None, code: str | None, name: str) -> dict | None:
        """과목이 그 트랙의 편성표에 있으면 편성 정보를 돌려준다. 코드가 없으면 이름으로 찾는다."""
        if not unit_id:
            return None
        idx = self._index.get(unit_id, {})
        return (idx.get(code) if code else None) or idx.get(norm(name))

    def _unit_of(self, track: str) -> str:
        """이름으로 찾은 트랙의 id. 우리 자료에 없으면 빈 글자다."""
        return next(
            (u["id"] for u in self.units.values() if norm(u["name"]) == norm(track)), ""
        )

    def courses_of(self, track: str) -> list[dict[str, Any]]:
        """이름으로 찾은 트랙의 편성표. 우리 자료에 없는 트랙이면 비어 있다. 학년이 정해지지 않은 과목은 0이다."""
        unit_id = self._unit_of(track)
        rows = {id(r): r for r in self._index.get(unit_id, {}).values()}
        return [
            {
                "code": r["code"],
                "name": r["name"],
                "type": REQUIREMENT_TYPE[r["category"]],
                "grade": r["year"] or 0,
            }
            for r in rows.values()
        ]

    def requirements(self, cohort: int, tracks: list[str]) -> dict[str, Any]:
        """졸업요건 안내. 학생이 얼마나 채웠는지는 넣지 않는다 (이수내역에 있다)."""
        catalog = self.for_cohort(cohort)
        common = self.rules["common"]
        general = self.rules_for(cohort)["liberal"]

        def courses(track: str, kind: str) -> list[dict[str, Any]]:
            """그 구분의 과목. slots는 듣는 학년과 학기이고, 1·2학기에 다 열리면 둘이다."""
            out: dict[str, dict[str, Any]] = {}
            for r in catalog.curriculum.get(self._unit_of(track), []):
                # (IPP) 과목은 IPP에 참여하는 학생에게만 전공필수다
                if r["category"] != kind or "(IPP)" in r["name"]:
                    continue
                course = out.setdefault(
                    norm(r["name"]), {"code": r["code"], "name": r["name"], "slots": []}
                )
                slot = {"grade": r["year"], "term": r["semester"]}
                if slot not in course["slots"]:
                    course["slots"].append(slot)
            order = lambda slot: (slot["grade"] or 5, slot["term"] or 3)  # noqa: E731
            for course in out.values():
                course["slots"].sort(key=order)
            return sorted(out.values(), key=lambda c: order(c["slots"][0]))

        return {
            "points": common["points"],
            "min_gpa": common["min_gpa"],
            "general": general
            and {
                "areas": general["areas"],
                "area_names": self.rules["liberal_areas"] if general["areas"] else [],
                "courses": [
                    {
                        "name": c["name"],
                        "alternatives": [
                            *c.get("alternatives", []),
                            *([c["undeclared_alt"]] if "undeclared_alt" in c else []),
                        ],
                    }
                    for c in general.get("basic_courses", [])
                ],
            },
            "tracks": {
                track: {
                    "basic": courses(track, "basic"),
                    "required": courses(track, "required"),
                    "certification": self.certification.get(self._unit_of(track)),
                }
                for track in tracks
            },
        }

    def for_cohort(self, cohort: int) -> "Catalog":
        """그 학번의 편성표만 담은 사본.

        교육과정이 바뀐 트랙은 과목에 cohort_from(그 학번부터)이나 cohort_to(그 학번까지)가 있다.
        같은 과목이 옛 교육과정에서는 전공필수, 새 교육과정에서는 전공선택일 수 있다.
        """
        out = copy.copy(self)
        out.curriculum = {
            uid: [
                r
                for r in rows
                if (r["cohort_from"] or cohort) <= cohort <= (r["cohort_to"] or cohort)
            ]
            for uid, rows in self.curriculum.items()
        }
        out._index = {uid: _index(rows) for uid, rows in out.curriculum.items()}
        return out

    def rules_for(self, cohort: int) -> dict[str, Any]:
        """그 학번의 졸업요건. 교양 기준을 모르는 학번(16학번 이전)은 liberal이 None이다."""
        liberal = next(
            (
                r
                for r in self.rules["liberal"]
                if r["cohort_from"] <= cohort <= (r["cohort_to"] or cohort)
            ),
            None,
        )
        return {**self.rules, "liberal": liberal}


class CatalogUnavailable(Exception):
    """켜진 뒤로 DB에서 기준 자료를 한 번도 읽지 못했다."""


_catalog: Catalog | None = None
_read_at = 0.0
_reading = threading.Lock()


def get_catalog() -> Catalog:
    """DB의 기준 자료. 1분마다 다시 읽고, 읽지 못하거나 잘못 적혀 있으면 마지막으로 읽은 것을 쓴다."""
    global _catalog, _read_at

    def fresh() -> bool:
        return _catalog is not None and time.monotonic() - _read_at < REFRESH

    # 다시 읽는 동안 다른 요청은 기다리지 않고 전에 읽은 것을 쓴다. 처음이면 기다린다
    if not fresh() and _reading.acquire(blocking=_catalog is None):
        try:
            if not fresh():
                _catalog = Catalog(read_tables())
                _read_at = time.monotonic()
        except Exception as error:
            log.error("졸업요건 자료를 읽지 못함: %s: %s", type(error).__name__, error)
            if _catalog is None:
                raise CatalogUnavailable from None
            _read_at = time.monotonic()
        finally:
            _reading.release()
    assert _catalog is not None
    return _catalog

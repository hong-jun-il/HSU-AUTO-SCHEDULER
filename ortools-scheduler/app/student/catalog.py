"""졸업요건 판정에 쓰는 기준 자료(data/). coursefit의 data/catalog에서 필요한 값만 옮겼다."""

import copy
import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA = Path(__file__).resolve().parent / "data"
CATEGORY_KO = {"basic": "전기", "required": "전필", "elective": "전선"}
# 백엔드와 화면이 쓰는 이수구분 이름
REQUIREMENT_TYPE = {
    "basic": "MAJOR_BASIC",
    "required": "MAJOR_REQUIRED",
    "elective": "MAJOR_ELECTIVE",
}


def norm(name: str) -> str:
    return re.sub(r"[\sㆍ·・]", "", name)


def _load(name: str) -> dict[str, Any]:
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def _curriculum() -> dict[str, list[dict[str, Any]]]:
    """홈페이지의 편성표에, 비어 있거나 어긋난 곳을 시간표와 가이드북으로 채운 것을 얹는다."""
    rows: dict[str, list[dict[str, Any]]] = _load("curriculum.json")["curriculum"]
    extra = _load("curriculum_extra.json")
    for unit_id, more in extra["add"].items():
        rows.setdefault(unit_id, []).extend(more)
    for unit_id, changed in extra["category"].items():
        for r in rows[unit_id]:
            r["category"] = changed.get(r["name"], r["category"])
    return rows


def _index(rows: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """과목코드와 이름으로 편성표의 과목을 찾는 표. 두 번 올라 있으면 앞의 것을 쓴다."""
    out: dict[str, dict[str, Any]] = {}
    for r in rows:
        for key in (r["code"], norm(r["name"])):
            if key:
                out.setdefault(key, r)
    return out


class Catalog:
    def __init__(self) -> None:
        raw = _load("units.json")
        self.units: dict[str, dict] = {u["id"]: u for u in raw["units"]}
        self.admission_units: dict[str, dict] = {
            a["id"]: a for a in raw["admission_units"]
        }
        self.curriculum = _curriculum()
        self.rules = _load("graduation_rules.json")
        self._index = {uid: _index(rows) for uid, rows in self.curriculum.items()}

    def unit_name(self, unit_id: str | None) -> str | None:
        return self.units[unit_id]["name"] if unit_id else None

    def lookup(self, unit_id: str | None, code: str | None, name: str) -> dict | None:
        """과목이 그 트랙의 편성표에 있으면 편성 정보를 돌려준다. 코드가 없으면 이름으로 찾는다."""
        if not unit_id:
            return None
        idx = self._index.get(unit_id, {})
        return (idx.get(code) if code else None) or idx.get(norm(name))

    def courses_of(self, track: str) -> list[dict[str, Any]]:
        """이름으로 찾은 트랙의 편성표. 우리 자료에 없는 트랙이면 비어 있다. 학년이 정해지지 않은 과목은 0이다."""
        unit_id = next(
            (u["id"] for u in self.units.values() if norm(u["name"]) == norm(track)), ""
        )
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

    def for_cohort(self, cohort: int) -> "Catalog":
        """그 학번의 편성표만 담은 사본.

        교육과정이 바뀐 트랙은 과목에 cohort_from(그 학번부터)이나 cohort_to(그 학번까지)가 있다.
        같은 과목이 옛 교육과정에서는 전공필수, 새 교육과정에서는 전공선택일 수 있다.
        """
        out = copy.copy(self)
        out._index = {
            uid: _index(
                [
                    r
                    for r in rows
                    if r.get("cohort_from", cohort)
                    <= cohort
                    <= r.get("cohort_to", cohort)
                ]
            )
            for uid, rows in self.curriculum.items()
        }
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


@lru_cache
def get_catalog() -> Catalog:
    return Catalog()

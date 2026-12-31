"use client";

/**
 * 내 일정 탭 — 개인 고정 일정 목록 + 추가 폼. (controlled)
 * 실제 앱처럼 하나의 일정이 여러 요일/시간 블록(offline_schedules)을 가진다. (최대 5개)
 * 추가한 일정은 시간표 그리드에도 블록으로 표시된다(상위 화면이 소유).
 */

import clsx from "clsx";
import { useState } from "react";

export type PSBlock = { day: number; s: number; e: number };
export type PersonalSchedule = {
  id: string;
  name: string;
  blocks: PSBlock[];
};

const DAYS = ["월", "화", "수", "목", "금"];
const HOURS = Array.from({ length: 16 }, (_, i) => 9 + i); // 9~24
const MAX_BLOCKS = 5;

type Props = {
  schedules: PersonalSchedule[];
  onAdd: (name: string, blocks: PSBlock[]) => void;
  onRemove: (id: string) => void;
};

const selectCls =
  "bg-light-hsu border-border-hsu focus:border-hsu h-11 w-full cursor-pointer rounded-lg border-2 px-1.5 text-xs outline-none";

export default function PersonalScheduleTab({
  schedules,
  onAdd,
  onRemove,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [blocks, setBlocks] = useState<PSBlock[]>([{ day: 0, s: 18, e: 21 }]);
  const [err, setErr] = useState<string | null>(null);

  const setBlock = (i: number, patch: Partial<PSBlock>) =>
    setBlocks((prev) => prev.map((b, idx) => (idx === i ? { ...b, ...patch } : b)));
  const addBlock = () =>
    setBlocks((prev) =>
      prev.length >= MAX_BLOCKS ? prev : [...prev, { day: 0, s: 18, e: 21 }],
    );
  const removeBlock = (i: number) =>
    setBlocks((prev) =>
      prev.length === 1 ? prev : prev.filter((_, idx) => idx !== i),
    );
  const reset = () => {
    setName("");
    setBlocks([{ day: 0, s: 18, e: 21 }]);
    setErr(null);
  };

  const submit = () => {
    if (!name.trim()) {
      setErr("일정 이름을 입력하세요.");
      return;
    }
    if (blocks.some((b) => b.e <= b.s)) {
      setErr("끝 시간이 시작보다 늦어야 합니다.");
      return;
    }
    onAdd(name.trim(), blocks);
    reset();
    setAdding(false);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-border-hsu-100 flex items-center justify-between border-b p-5">
        <span className="text-hsu-black-500 text-sm font-bold">개인 일정</span>
        <button
          type="button"
          onClick={() => {
            setAdding((v) => !v);
            setErr(null);
          }}
          className="bg-hsu rounded-lg px-3 py-2 text-xs font-bold text-white"
        >
          {adding ? "닫기" : "+ 추가"}
        </button>
      </div>

      <div className="scrollbar-hidden flex-1 space-y-3 overflow-y-auto p-4">
        {adding && (
          <div className="border-border-hsu bg-light-hsu space-y-3 rounded-xl border p-4">
            <input
              value={name}
              onChange={(e2) => setName(e2.target.value)}
              placeholder="일정 이름 (예: 알바, 스터디)"
              className="border-border-hsu focus:border-hsu h-11 w-full rounded-lg border-2 bg-white px-3 text-xs outline-none"
            />
            <div className="space-y-2">
              <div className="text-hsu-black-300 text-xxs font-semibold">
                요일 · 시간 (여러 개 가능)
              </div>
              {blocks.map((b, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <select
                    value={b.day}
                    onChange={(e2) => setBlock(i, { day: Number(e2.target.value) })}
                    className={selectCls}
                  >
                    {DAYS.map((d, di) => (
                      <option key={d} value={di}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={b.s}
                    onChange={(e2) => setBlock(i, { s: Number(e2.target.value) })}
                    className={selectCls}
                  >
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {h}:00
                      </option>
                    ))}
                  </select>
                  <span className="text-hsu-black-300 shrink-0 text-xxs">~</span>
                  <select
                    value={b.e}
                    onChange={(e2) => setBlock(i, { e: Number(e2.target.value) })}
                    className={selectCls}
                  >
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {h}:00
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => removeBlock(i)}
                    disabled={blocks.length === 1}
                    aria-label="시간 삭제"
                    className="text-hsu-black-300 shrink-0 px-1 text-sm leading-none hover:text-red-600 disabled:opacity-30"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addBlock}
              disabled={blocks.length >= MAX_BLOCKS}
              className="text-hsu text-xxs font-semibold disabled:opacity-40"
            >
              + 요일/시간 추가
            </button>
            {err && <p className="text-xxs text-red-600">{err}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setAdding(false);
                  reset();
                }}
                className="bg-light-hsu border-border-hsu text-hsu-black-500 rounded-lg border px-3 py-2 text-xs font-semibold"
              >
                취소
              </button>
              <button
                type="button"
                onClick={submit}
                className="bg-hsu rounded-lg px-4 py-2 text-xs font-bold text-white"
              >
                추가
              </button>
            </div>
          </div>
        )}

        {schedules.length === 0 && !adding ? (
          <div className="text-hsu-black-300 flex h-full flex-col items-center justify-center gap-2 py-16 text-center text-xs">
            <span className="text-2xl">🗓️</span>
            알바·스터디 같은 고정 일정을 추가하면
            <br />그 시간을 비워서 시간표를 짭니다.
          </div>
        ) : (
          schedules.map((ps) => (
            <div
              key={ps.id}
              className="border-border-hsu-100 rounded-xl border bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-hsu-black-500 truncate text-sm font-bold">
                  {ps.name}
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(ps.id)}
                  aria-label={`${ps.name} 삭제`}
                  className="text-hsu-black-300 shrink-0 px-1 text-sm leading-none hover:text-red-600"
                >
                  ✕
                </button>
              </div>
              <div className="text-hsu-black-300 mt-1 space-y-0.5 text-xxs">
                {[...ps.blocks]
                  .sort((a, b) => a.day - b.day || a.s - b.s)
                  .map((b, i) => (
                    <div key={i}>
                      {DAYS[b.day]} · {b.s}:00~{b.e}:00
                    </div>
                  ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

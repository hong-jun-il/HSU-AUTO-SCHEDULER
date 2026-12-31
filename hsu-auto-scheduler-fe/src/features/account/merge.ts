import { PersonalScheduleType } from "@/types/schemas/personal_schedule.schema";

/** 시간표에서 서버에 저장하는 것 */
export type TimetableContent = {
  lecture_ids: string[];
  personal_schedules: PersonalScheduleType[];
};

export type SavedTimetable = TimetableContent & {
  semester_id: string;
  version: number;
};

/** 내용이 같으면 같은 글이 된다. 담은 순서와 서버가 돌려주는 칸의 순서는 보지 않는다 */
export const contentKey = ({
  lecture_ids,
  personal_schedules,
}: TimetableContent) =>
  JSON.stringify([
    [...lecture_ids].sort(),
    personal_schedules
      .map((personal) => [
        personal.id,
        personal.personal_schedule_name,
        personal.offline_schedules.map((time) => [
          time.day,
          time.start_time,
          time.end_time,
          time.place,
        ]),
      ])
      .sort(),
  ]);

const isEmpty = (content?: TimetableContent) =>
  !content ||
  content.lecture_ids.length + content.personal_schedules.length === 0;

export type Merge = {
  /** 서버의 것을 가져올 학기 */
  pull: SavedTimetable[];
  /** 이 브라우저의 것을 저장할 학기 */
  push: string[];
  /** 둘이 달라 학생에게 물어볼 학기 */
  ask: SavedTimetable[];
  /** 이미 같은 학기 */
  same: SavedTimetable[];
};

/**
 * 서버에 저장된 시간표와 이 브라우저의 시간표를 학기마다 맞춘다.
 * mine은 이 브라우저의 시간표가 지금 로그인한 학생의 것인지다. 그러면 어느 쪽이 나중인지 알 수 있어 묻지 않는다.
 */
export function planMerge({
  saved,
  local,
  versions,
  unsaved,
  mine,
}: {
  saved: SavedTimetable[];
  local: Record<string, TimetableContent>;
  versions: Record<string, number>;
  unsaved: string[];
  mine: boolean;
}): Merge {
  const out: Merge = { pull: [], push: [], ask: [], same: [] };
  for (const item of saved) {
    const id = item.semester_id;
    const here = local[id];
    if (mine && unsaved.includes(id)) out.push.push(id);
    else if (mine) {
      if (versions[id] !== item.version) out.pull.push(item);
    } else if (isEmpty(here)) out.pull.push(item);
    else if (contentKey(here) === contentKey(item)) out.same.push(item);
    else out.ask.push(item);
  }
  const known = new Set(saved.map((item) => item.semester_id));
  for (const id of Object.keys(local)) {
    if (known.has(id)) continue;
    if (!isEmpty(local[id]) || (mine && unsaved.includes(id)))
      out.push.push(id);
  }
  return out;
}

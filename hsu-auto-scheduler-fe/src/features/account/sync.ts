import { QueryClient } from "@tanstack/react-query";
import { toast } from "@/components/kit/toast";
import { useTimetableStore } from "@/store/timetable/timetableStore";
import { api, ApiError, ImportResult } from "../api";
import { lecturesQuery } from "../hooks";
import { useStudentStore } from "../record/record";
import { forgetAccount, useAccount } from "./account";
import {
  contentKey,
  planMerge,
  SavedTimetable,
  TimetableContent,
} from "./merge";

/** 이만큼 손을 멈추면 저장한다 */
const SAVE_AFTER_MS = 800;
/** 다시 보았을 때, 이만큼 지났으면 다른 기기에서 바꾼 것이 있는지 본다 */
const REFRESH_AFTER_MS = 60 * 1000;

const contentOf = (semester: string): TimetableContent => {
  const { selectedCourses, personalSchedules } = useTimetableStore.getState();
  return {
    lecture_ids: (selectedCourses[semester] ?? []).map((item) => item.id),
    personal_schedules: personalSchedules[semester] ?? [],
  };
};

const allContents = () => {
  const { selectedCourses, personalSchedules } = useTimetableStore.getState();
  const semesters = Object.keys({ ...selectedCourses, ...personalSchedules });
  return Object.fromEntries(semesters.map((id) => [id, contentOf(id)]));
};

const markUnsaved = (semesters: string[]) =>
  useAccount.setState(({ unsaved }) => ({
    unsaved: [...new Set([...unsaved, ...semesters])],
  }));

const markSaved = (semester: string, version?: number) =>
  useAccount.setState(({ unsaved, versions }) => ({
    unsaved: unsaved.filter((id) => id !== semester),
    ...(version !== undefined && {
      versions: { ...versions, [semester]: version },
    }),
  }));

/** 로그인이 풀렸다. 시간표와 저장하지 못한 표시는 남겨 두었다가 다시 불러오면 이어서 저장한다 */
function expire() {
  useAccount.setState({ token: null, student: null });
  toast("로그인이 풀렸어요. 이수내역을 다시 불러오면 시간표도 저장돼요.");
}

/** 로그인이 풀린 것이면 그렇게 두고 true를 준다 */
function expired(error: unknown, token: string): boolean {
  if (!(error instanceof ApiError && error.code === "LOGIN_REQUIRED"))
    return false;
  if (useAccount.getState().token === token) expire();
  return true;
}

let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;

/** 저장하지 못한 학기를 모두 저장한다. 서버에 닿지 못하면 오류를 던지고, 표시는 남아 다음에 다시 한다 */
export function saveNow(): Promise<void> {
  clearTimeout(timer);
  running ??= save().finally(() => {
    running = null;
  });
  return running;
}

const saveQuietly = () => void saveNow().catch(() => {});

async function save() {
  for (;;) {
    const { token, unsaved } = useAccount.getState();
    const [semester] = unsaved;
    if (!token || !semester) return;
    const content = contentOf(semester);
    try {
      const { version } = await api.saveTimetable(token, semester, content);
      const settled = contentKey(contentOf(semester)) === contentKey(content);
      markSaved(semester, version);
      // 저장하는 사이에 또 바꾸었으면 한 번 더 저장한다
      if (!settled) markUnsaved([semester]);
    } catch (error) {
      if (expired(error, token)) return;
      const refused =
        error instanceof ApiError && [400, 404].includes(error.status);
      if (!refused) throw error;
      // 다시 보내도 받지 않을 값이다. 시간표를 또 바꾸면 그때 다시 해 본다
      markSaved(semester);
    }
  }
}

let pulling = false;

/** 서버의 시간표로 바꾼다. 이미 담겨 있던 분반은 고른 트랙의 이수구분이 있어 그대로 쓴다 */
export async function pull(client: QueryClient, saved: SavedTimetable) {
  const { semester_id: semester, version } = saved;
  const lectures =
    saved.lecture_ids.length > 0
      ? await client.fetchQuery(lecturesQuery(semester, null))
      : [];
  // 받는 사이에 이 기기에서 바꾸었으면 그것을 남긴다
  if (useAccount.getState().unsaved.includes(semester)) return;
  const here = useTimetableStore.getState().selectedCourses[semester] ?? [];
  const byId = new Map([...lectures, ...here].map((item) => [item.id, item]));
  pulling = true;
  useTimetableStore.setState((state) => ({
    selectedCourses: {
      ...state.selectedCourses,
      [semester]: saved.lecture_ids.flatMap((id) => byId.get(id) ?? []),
    },
    personalSchedules: {
      ...state.personalSchedules,
      [semester]: saved.personal_schedules,
    },
  }));
  pulling = false;
  markSaved(semester, version);
}

let refreshedAt = 0;

/** 서버의 이수내역과 시간표를 받아 맞춘다. 닿지 못하면 브라우저에 있는 것을 그대로 쓴다 */
async function refresh(client: QueryClient) {
  const { token } = useAccount.getState();
  if (!token || Date.now() - refreshedAt < REFRESH_AFTER_MS) return;
  refreshedAt = Date.now();
  try {
    const { student, record, timetables } = await api.me(token);
    if (useAccount.getState().token !== token) return;
    useAccount.setState({ student });
    useStudentStore.getState().setRecord(record);
    const { versions, unsaved } = useAccount.getState();
    const plan = planMerge({
      saved: timetables,
      local: allContents(),
      versions,
      unsaved,
      mine: true,
    });
    markUnsaved(plan.push);
    // 강의 목록을 못 받은 학기는 번호가 맞지 않아 다음에 다시 가져온다
    await Promise.allSettled(plan.pull.map((item) => pull(client, item)));
    await saveNow();
  } catch (error) {
    if (!expired(error, token)) refreshedAt = 0;
  }
}

/** 시간표가 바뀌면 저장하고, 화면을 다시 보면 다른 기기에서 바꾼 것을 받는다. 멈추는 함수를 돌려준다 */
export function startSync(client: QueryClient): () => void {
  const stop = useTimetableStore.subscribe((state, before) => {
    if (pulling || !useAccount.getState().owner) return;
    const changed = Object.keys({
      ...state.selectedCourses,
      ...state.personalSchedules,
    }).filter((id) => {
      const [now, old] = [state, before].map((s) => ({
        lectures: s.selectedCourses[id],
        personals: s.personalSchedules[id],
      }));
      if (now.lectures === old.lectures && now.personals === old.personals)
        return false;
      const key = ({ lectures = [], personals = [] }: typeof now) =>
        contentKey({
          lecture_ids: lectures.map((item) => item.id),
          personal_schedules: personals,
        });
      return key(now) !== key(old);
    });
    if (changed.length === 0) return;
    markUnsaved(changed);
    clearTimeout(timer);
    timer = setTimeout(saveQuietly, SAVE_AFTER_MS);
  });
  const look = () => {
    if (document.visibilityState === "visible") void refresh(client);
    // 화면을 떠날 때는 기다리지 않고 저장한다
    else saveQuietly();
  };
  look();
  document.addEventListener("visibilitychange", look);
  window.addEventListener("online", saveQuietly);
  return () => {
    stop();
    document.removeEventListener("visibilitychange", look);
    window.removeEventListener("online", saveQuietly);
  };
}

const clearTimetables = () => {
  pulling = true;
  useTimetableStore.setState({ selectedCourses: {}, personalSchedules: {} });
  pulling = false;
};

/** 방금 이수내역을 불러왔다. 저장해 둔 시간표를 맞추고, 학생에게 물어볼 학기를 돌려준다 */
export async function signIn(
  client: QueryClient,
  { token, student, record, timetables }: ImportResult,
): Promise<SavedTimetable[]> {
  const { owner, versions, unsaved } = useAccount.getState();
  const mine = owner === student.id;
  // 이 브라우저에 다른 학생의 시간표가 남아 있다. 그 학생의 것은 서버에 있다
  if (owner && !mine) clearTimetables();
  const known = mine ? { versions, unsaved } : { versions: {}, unsaved: [] };
  refreshedAt = Date.now();
  useAccount.setState({ token, student, owner: student.id, ...known });
  useStudentStore.getState().setRecord(record);
  const plan = planMerge({
    saved: timetables,
    local: allContents(),
    ...known,
    mine,
  });
  plan.same.forEach((item) => markSaved(item.semester_id, item.version));
  markUnsaved(plan.push);
  await Promise.allSettled(plan.pull.map((item) => pull(client, item)));
  saveQuietly();
  return plan.ask;
}

/** 저장해 둔 것 대신 이 브라우저의 시간표를 남긴다 */
export function keepLocal(asked: SavedTimetable[]) {
  markUnsaved(asked.map((item) => item.semester_id));
  saveQuietly();
}

/** 이 브라우저에 남은 것을 비운다 */
function clearBrowser() {
  forgetAccount();
  useStudentStore.getState().clearRecord();
  clearTimetables();
}

/** 저장하지 못한 시간표를 저장하고 로그아웃한다. 서버에 닿지 못하면 오류를 던지고 로그인한 채로 둔다 */
export async function signOut() {
  await saveNow();
  const { token } = useAccount.getState();
  // 저장하다가 로그인이 풀린 것을 알았다. 저장하지 못한 시간표를 지우지 않는다
  if (!token) return false;
  try {
    await api.logout(token);
  } catch (error) {
    if (!(error instanceof ApiError && error.code === "LOGIN_REQUIRED"))
      throw error;
  }
  clearBrowser();
  return true;
}

/** 서버와 이 브라우저에서 내 것을 모두 지운다 */
export async function removeAccount() {
  const { token } = useAccount.getState();
  if (!token) return false;
  try {
    await api.removeMe(token);
  } catch (error) {
    if (expired(error, token)) return false;
    throw error;
  }
  clearBrowser();
  return true;
}

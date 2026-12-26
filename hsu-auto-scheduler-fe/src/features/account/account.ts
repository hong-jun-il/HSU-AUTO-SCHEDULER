import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DayOrNightEnum } from "@/enums/day_or_night.enum";

/** 로그인한 학생. 이 브라우저에는 저장하지 않고 열 때마다 서버에서 받는다 */
export type Student = {
  id: string;
  student_no: string;
  name: string;
  admission_year: number;
  department: string;
  grade: number;
  term: number;
  day_or_night: DayOrNightEnum.DAY | DayOrNightEnum.NIGHT;
  tracks: string[];
};

type Account = {
  /** 이수내역을 불러올 때 받은 로그인 값. 7일 동안 쓰지 않으면 서버에서 지워진다 */
  token: string | null;
  student: Student | null;
  /** 이 브라우저의 시간표가 누구의 것인지 (Student.id). 로그인이 풀려도 남는다 */
  owner: string | null;
  /** 마지막으로 맞춘 서버 시간표의 번호 (학기마다) */
  versions: Record<string, number>;
  /** 바꾸었지만 아직 서버에 저장하지 못한 학기 */
  unsaved: string[];
};

const NOBODY: Account = {
  token: null,
  student: null,
  owner: null,
  versions: {},
  unsaved: [],
};

export const useAccount = create<Account>()(
  persist(() => NOBODY, {
    name: "Scheduler-Account",
    version: 1,
    partialize: ({ token, owner, versions, unsaved }) => ({
      token,
      owner,
      versions,
      unsaved,
    }),
  }),
);

export const forgetAccount = () => useAccount.setState(NOBODY);

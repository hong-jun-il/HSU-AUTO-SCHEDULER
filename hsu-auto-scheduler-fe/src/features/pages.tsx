"use client";

import ClientOnly from "@/components/kit/ClientOnly";
import Shell from "@/components/kit/Shell";
import RecommendScreen from "./recommend/RecommendScreen";
import ImportScreen from "./record/ImportScreen";
import RecordScreen from "./record/RecordScreen";
import TimetableScreen from "./timetable/TimetableScreen";

/** 시간표와 이수내역이 브라우저에 있어, 화면은 모두 브라우저에서 그린다 */
export const TimetablePage = () => (
  <ClientOnly>
    <Shell>
      {(semester) => <TimetableScreen key={semester} semester={semester} />}
    </Shell>
  </ClientOnly>
);

export const RecommendPage = () => (
  <ClientOnly>
    <Shell>
      {(semester) => <RecommendScreen key={semester} semester={semester} />}
    </Shell>
  </ClientOnly>
);

export const RecordPage = () => (
  <ClientOnly>
    <Shell>{() => <RecordScreen />}</Shell>
  </ClientOnly>
);

export const ImportPage = () => (
  <ClientOnly>
    <ImportScreen />
  </ClientOnly>
);

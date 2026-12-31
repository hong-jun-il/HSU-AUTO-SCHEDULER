"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogTitle,
} from "@/components/kit/Dialog";
import { toast } from "@/components/kit/toast";
import { DayOrNightEnum } from "@/enums/day_or_night.enum";
import { useHref } from "../hooks";
import { Student, useAccount } from "./account";
import { removeAccount, signOut } from "./sync";

const rows = (student: Student): [string, string][] => [
  ["학번", student.student_no],
  ["소속", student.department],
  [
    "학년",
    `${student.grade}학년 ${student.term}학기` +
      (student.day_or_night === DayOrNightEnum.NIGHT ? " · 야간" : ""),
  ],
  ["트랙", student.tracks.join("\n") || "아직 없음"],
];

/** 로그인한 학생이 누구인지 보고, 로그아웃하거나 저장한 것을 지운다 */
export default function AccountDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const href = useHref();
  const student = useAccount((state) => state.student);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);

  /** 끝나면 이 브라우저가 비어 있으므로 시간표로 간다. 로그인이 이미 풀려 있었으면 창만 닫는다 */
  const leave = async (work: () => Promise<boolean>, message: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (await work()) {
        toast(message);
        router.push(href("/timetable"));
      }
      onClose();
    } catch (error) {
      setBusy(false);
      setRemoving(false);
      toast(error instanceof Error ? error.message : "다시 해 주세요.");
    }
  };

  if (removing)
    return (
      <ConfirmDialog
        title="저장한 내 정보를 모두 지울까요?"
        body="이수내역과 모든 학기의 시간표가 지워지고, 되돌릴 수 없어요."
        confirmLabel="모두 지우기"
        danger
        onConfirm={() => leave(removeAccount, "내 정보를 모두 지웠어요")}
        onClose={() => setRemoving(false)}
      />
    );

  return (
    <Dialog label="내 정보" onClose={onClose}>
      <DialogTitle>{student?.name ?? "내 정보"}</DialogTitle>
      {student ? (
        <dl className="flex flex-col gap-[14px] pt-[20px]">
          {rows(student).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-[16px]">
              <dt className="text-muted flex-none font-medium">{label}</dt>
              <dd className="text-right leading-[1.45] font-bold break-keep whitespace-pre-line tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-body pt-[8px] leading-[1.5] break-keep">
          서버에 연결하지 못해 보여 줄 수 없어요.
        </p>
      )}
      <div className="flex gap-[8px] pt-[24px]">
        <Button tone="remove" onClick={() => setRemoving(true)}>
          모두 지우기
        </Button>
        <Button
          tone="quiet"
          className="flex-1"
          disabled={busy}
          onClick={() =>
            leave(signOut, "로그아웃했어요. 시간표는 저장해 두었어요.")
          }
        >
          로그아웃
        </Button>
      </div>
    </Dialog>
  );
}

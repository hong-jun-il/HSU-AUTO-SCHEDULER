"use client";

import { useState } from "react";
import { Button, Dialog, DialogTitle } from "@/components/kit/Dialog";
import openLecturePlan from "@/utils/openLecturePlan";
import { useLectures, useMyTimetable, usePickCounts } from "../../hooks";
import { Profile } from "../../record/record";
import {
  busyOf,
  courseMeta,
  crossOf,
  groupCourses,
  Section,
} from "../lectures";
import CrossDialog from "./CrossDialog";
import SectionRows from "./SectionRows";

/** 시간표의 강의를 누르면 뜬다. 다른 분반으로 바꾸거나 시간표에서 뺀다. */
export default function PickDialog({
  semester,
  section,
  profile,
  onClose,
}: {
  semester: string;
  /** 담겨 있는 분반 */
  section: Section;
  profile: Profile | null;
  onClose: () => void;
}) {
  const { sections, personals, setSections } = useMyTimetable(semester);
  const { data } = useLectures(semester, null);
  const picks = usePickCounts(semester);
  // 강의 목록을 받지 못했으면 지금 담은 분반 한 줄만 보여준다
  const all = data?.filter((item) => item.code === section.code) ?? [];
  const [course] = groupCourses(all.length > 0 ? all : [section], false);
  const [selected, setSelected] = useState(section.id);
  const pick = course.sections.find((item) => item.id === selected);
  const same = !pick || selected === section.id;
  const cross = pick ? crossOf(pick, profile?.day_or_night) : null;
  const [crossing, setCrossing] = useState(false);
  const change = () => {
    if (!same)
      setSections(
        sections.map((item) =>
          item.id === section.id
            ? {
                ...pick,
                requirement_types: section.requirement_types,
                grades: section.grades,
              }
            : item,
        ),
      );
    onClose();
  };

  return (
    <>
      <Dialog label={`${section.name} 분반`} onClose={onClose} wide>
        <div className="flex flex-col gap-[5px] px-[8px] pb-[12px]">
          <DialogTitle>{section.name}</DialogTitle>
          <span className="text-muted text-[13px]">
            {courseMeta({ ...course, types: section.requirement_types })}
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <SectionRows
            name={section.name}
            sections={course.sections}
            selected={selected}
            busy={busyOf(sections, personals)}
            mine={profile?.day_or_night}
            picks={picks}
            onSelect={(item) => setSelected(item.id)}
          />
        </div>
        <div className="flex gap-[8px] pt-[14px]">
          <Button
            tone="remove"
            onClick={() => {
              setSections(sections.filter((item) => item.id !== section.id));
              onClose();
            }}
          >
            빼기
          </Button>
          {pick?.plan_code && (
            <Button
              tone="quiet"
              onClick={() => openLecturePlan(pick.plan_code!)}
            >
              강의계획서
            </Button>
          )}
          <Button
            className="flex-1"
            onClick={() => (!same && cross ? setCrossing(true) : change())}
          >
            {same ? "닫기" : "바꾸기"}
          </Button>
        </div>
      </Dialog>
      {crossing && cross && (
        <CrossDialog
          course={cross}
          onConfirm={change}
          onClose={() => setCrossing(false)}
        />
      )}
    </>
  );
}

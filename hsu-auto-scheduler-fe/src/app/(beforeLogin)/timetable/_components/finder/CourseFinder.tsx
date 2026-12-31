"use client";

import DropDownArrow from "@/assets/icons/DropDownArrow";
import { useShallow } from "zustand/shallow";
import { motion } from "framer-motion";
import { useTimetableStore } from "@/store/timetable/timetableStore";
import { useState } from "react";
import clsx from "clsx";
import CourseFinderTabChanger from "./CourseFinderTabChanger";
import CourseTab from "./CourseTab";
import PersonalScheduleTab from "./personal_schedule/PersonalScheduleTab";

export default function CourseFinder() {
  const { isOpen, setClose, courseFinderHeight } = useTimetableStore(
    useShallow((state) => ({
      isOpen: state.isOpen,
      setClose: state.setClose,
      courseFinderHeight: state.courseFinderHeight,
    })),
  );

  const [editMode, setEditMode] = useState<"course" | "schedule">("course");

  /*
    강의 행은 시트가 다 열린 뒤에 그린다.
    행 1,400여 개가 DOM 에 있는 채로 높이 애니메이션을 하면, 여는 순간 행마다 레이아웃을 다시 계산해
    데스크톱에서 한 프레임이 0.5초 가까이 멈춘다(content-visibility 가 보이게 바뀌는 판단도 행마다 일어남).
    닫을 때는 바로 행을 치워서 닫히는 애니메이션도 가볍게 한다.
  */
  const [isListReady, setIsListReady] = useState(false);
  if (!isOpen && isListReady) {
    setIsListReady(false);
  }

  return (
    <motion.div
      animate={{
        height: isOpen ? `${courseFinderHeight}dvh` : "0dvh",
        opacity: isOpen ? 1 : 0,
      }}
      initial={{ height: 0, opacity: 0 }}
      transition={{ duration: 1, ease: "easeInOut" }}
      onAnimationComplete={() => {
        if (isOpen) setIsListReady(true);
      }}
      className={clsx(
        "fixed bottom-0 z-(--z-index-course-finder) w-full bg-white px-5 py-7",
        "border-t-border border-t-course-finder-border border-t",
      )}
    >
      <CourseFinderTabChanger editMode={editMode} setEditMode={setEditMode} />
      <button
        onClick={setClose}
        className="border-course-finder-border absolute top-0 right-0 translate-y-[-98%] rounded-t-lg border border-b-0 bg-white p-5"
      >
        <DropDownArrow />
      </button>
      {editMode === "course" ? (
        <CourseTab isListReady={isListReady} />
      ) : (
        <PersonalScheduleTab />
      )}
    </motion.div>
  );
}

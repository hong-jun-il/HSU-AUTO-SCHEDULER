import { ConfirmDialog } from "@/components/kit/Dialog";

/**
 * 주간 학생이 야간 분반을, 야간 학생이 주간 분반을 담기 전에 한 번 알린다.
 * 조건은 학교의 "2026학년도 2학기 수강신청 정보 안내"를 따랐다. 본 수강신청에는 안 되고 정정 기간에만 열린다.
 */
export default function CrossDialog({
  course,
  onConfirm,
  onClose,
}: {
  /** 그 분반의 과정 */
  course: "주간" | "야간";
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <ConfirmDialog
      title={`${course} 분반을 담을까요?`}
      body="주야 교차는 수강신청 정정 기간에 자리가 남았을 때만 신청할 수 있어요. 학과마다 조건이 다를 수 있으니 공지를 확인해 주세요."
      confirmLabel="담기"
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}

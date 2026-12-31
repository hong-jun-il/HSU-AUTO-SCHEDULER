import { CreditPart } from "../lectures";

/** "전필 6 전선 9 선필교 3" */
export default function CreditParts({ parts }: { parts: CreditPart[] }) {
  return parts.map(({ label, credit }) => (
    <span key={label} className="whitespace-nowrap">
      {label} <b className="text-ink font-bold">{credit}</b>
    </span>
  ));
}

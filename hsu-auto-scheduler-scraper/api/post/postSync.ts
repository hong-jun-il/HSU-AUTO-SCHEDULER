import { BuiltMajor } from "../../utils/buildAll";
import { crawlerHeaders } from "./headers";

type SyncBody = {
  semester: string;
  majors: BuiltMajor[];
  unread: { code: string; section: string }[];
  force: boolean;
};

// 한 학기를 통째로 보내 백엔드의 강의를 맞춘다. 백엔드의 결과 메시지를 돌려준다
export async function postSync(body: SyncBody): Promise<string> {
  const res = await fetch(`${process.env.BASE_URL}/crawler/sync-semester`, {
    method: "POST",
    headers: crawlerHeaders(),
    body: JSON.stringify(body),
  });
  const answer = (await res.json().catch(() => ({}))) as { message?: string };
  if (!res.ok) throw new Error(`백엔드가 받지 않았어요 (HTTP ${res.status}): ${answer.message ?? ""}`);
  return answer.message ?? "완료";
}

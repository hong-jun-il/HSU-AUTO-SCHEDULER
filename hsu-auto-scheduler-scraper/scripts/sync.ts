/*
 * 학교 시간표 받기 → 변환 → 백엔드와 맞추기. 매일 도는 크론이 부른다.
 *
 *   npm run sync                      # 이번 학기
 *   npm run sync -- 2026-2            # 학기 지정
 *   npm run sync -- 2026-2 --dry-run  # 받아서 data/ 에 저장만 하고 보내지 않음
 *   npm run sync -- 2025-1 --saved    # 학교에서 받지 않고 data/ 에 저장해 둔 것을 보냄
 *   npm run sync -- 2026-2 --force    # 강의가 크게 줄어든 것이 맞다고 사람이 확인했을 때
 *
 * 환경변수: BASE_URL, CRAWLER_TOKEN (필수), CRAWL_USER_AGENT, ALERT_WEBHOOK_URL (선택)
 */
import fs from "fs/promises";
import path from "path";
import { buildAll } from "../utils/buildAll";
import { crawl } from "../utils/crawl";
import { currentSemester } from "../utils/currentSemester";
import { postSync } from "../api/post/postSync";
import { HSUInfoExport } from "../type/HSUInfo/HSUInfoExport.type";

// 읽지 못한 분반이 이만큼 넘으면 학교 화면의 구조가 바뀐 것으로 본다
const MAX_UNREAD = 0.01;
const SEMESTER = /^\d{4}-[1-4]$/;

type Options = { dryRun: boolean; saved: boolean; force: boolean };

async function run(semester: string, { dryRun, saved, force }: Options): Promise<string> {
  const file = path.resolve(process.cwd(), "data", `hsuinfo-${semester}.json`);
  const data: HSUInfoExport = saved
    ? JSON.parse(await fs.readFile(file, "utf-8"))
    : await crawl(semester, {
        userAgent: process.env.CRAWL_USER_AGENT || "timetable-sync/1.0",
        onProgress: (message) => console.log(message),
      });
  const { majors, unread, total } = buildAll(data);
  if (total === 0) return `${semester}: 아직 강의시간표가 나오지 않았어요`;

  const lines = unread.map((u) => `  ${u.code} ${u.section}분반: ${u.reason}`);
  if (unread.length > total * MAX_UNREAD) {
    throw new Error(`분반 ${total}개 중 ${unread.length}개를 읽지 못해 보내지 않아요\n${lines.slice(0, 10).join("\n")}`);
  }
  if (dryRun) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(data, null, 2), "utf-8");
    return `${semester}: 분반 ${total}개를 ${file} 에 저장했어요 (보내지 않음)`;
  }
  const message = await postSync({ semester, majors, unread: unread.map(({ code, section }) => ({ code, section })), force });
  if (unread.length) await alert(`${message}\n읽지 못해 이전 값을 둔 분반 ${unread.length}개\n${lines.join("\n")}`);
  return message;
}

// 디스코드·슬랙 웹훅. 주소를 정하지 않았으면 로그에만 남는다
async function alert(text: string) {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;
  const body = JSON.stringify({ content: text.slice(0, 1900), text: text.slice(0, 1900) });
  await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch((error) =>
    console.error(`알림을 보내지 못했어요: ${error.message}`),
  );
}

async function main() {
  const args = process.argv.slice(2);
  const semester = args.find((a) => !a.startsWith("--")) ?? currentSemester(new Date());
  const dryRun = args.includes("--dry-run");
  if (!SEMESTER.test(semester)) throw new Error(`학기는 2026-2 모양으로 써 주세요: "${semester}"`);
  if (!dryRun && !(process.env.BASE_URL && process.env.CRAWLER_TOKEN)) {
    throw new Error("BASE_URL과 CRAWLER_TOKEN을 정해 주세요");
  }
  console.log(`[${new Date().toISOString()}] ${semester} 강의 수집 시작`);
  try {
    console.log(await run(semester, { dryRun, saved: args.includes("--saved"), force: args.includes("--force") }));
  } catch (error) {
    await alert(`강의 수집 실패 (${semester})\n${(error as Error).message}`);
    throw error;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAll } from "../utils/buildAll";
import { crawl, CrawlBlocked, CrawlFailed } from "../utils/crawl";
import { currentSemester } from "../utils/currentSemester";

const ROW = {
  kwamokcode: "V020008",
  kwamokname: "Data &amp; Net",
  isugubun: "ELECTIVE",
  hakjum: "3",
  juya: "D",
  bunban: "A",
  haknean: "2",
  haknean_limit: "",
  prof: "Hong",
  classroom: "",
  plan: "X",
  bigo: "",
  kwamok_gubun: "F",
};
const row = (over: Partial<Record<keyof typeof ROW, string | null>> = {}) =>
  `<row>${Object.entries({ ...ROW, ...over })
    .filter(([, value]) => value !== null)
    .map(([name, value]) => `<${name}>${value}</${name}>`)
    .join("")}</row>`;
const MAJORS = `<?xml version="1.0"?>\n<root><items><item><tcd><![CDATA[V020]]></tcd><tnm><![CDATA[[V020] Web]]></tnm></item></items></root>`;

// 정해 둔 응답을 차례로 돌려주는 가짜 학교
const school = (...answers: (string | number)[]) => {
  const calls: string[] = [];
  const fetcher = (async (_: unknown, init: RequestInit) => {
    calls.push(String(init.body));
    const answer = answers[Math.min(calls.length, answers.length) - 1];
    return typeof answer === "number" ? new Response("", { status: answer }) : new Response(answer);
  }) as typeof fetch;
  return { calls, run: () => crawl("2026-2", { userAgent: "test", delayMs: 0, fetcher }) };
};

test("전공 목록과 전공마다의 강의를 받는다", async () => {
  const { calls, run } = school(MAJORS, `<rows>${row()}${row({ bunban: "B" })}</rows>`);
  const data = await run();
  assert.equal(data.majors[0].name, "Web");
  assert.deepEqual(data.majors[0].courses.map((c) => c.bunban), ["A", "B"]);
  assert.equal(data.majors[0].courses[0].kwamokname, "Data & Net");
  assert.deepEqual(calls, ["syearhakgi=20262", "gubun=history&syearhakgi=20262&sjungong=V020"]);
});

test("막히면 다시 시도하지 않는다", async () => {
  for (const answer of [403, "<html>Request Rejected</html>"]) {
    const { calls, run } = school(answer);
    await assert.rejects(run, CrawlBlocked);
    assert.equal(calls.length, 1);
  }
});

test("서버 오류는 세 번까지 시도한다", async () => {
  const recovered = school(500, 500, MAJORS, "<rows></rows>");
  assert.equal((await recovered.run()).majors.length, 1);
  const failed = school(500);
  await assert.rejects(failed.run, CrawlFailed);
  assert.equal(failed.calls.length, 3);
});

test("칸이 없어지거나 응답이 끊기면 멈춘다", async () => {
  await assert.rejects(school(MAJORS, `<rows>${row({ prof: null })}</rows>`).run, /prof 칸이 없어요/);
  await assert.rejects(school(MAJORS, `<rows>${row()}`).run, /끊겼어요/);
  await assert.rejects(school("<html></html>").run, CrawlFailed);
});

test("처음 보는 값이 있는 분반은 모든 전공에서 빼고 따로 알린다", () => {
  const good = { ...ROW, isugubun: "전선", juya: "주", kwamok_gubun: "대면수업", classroom: "공학관516 목2M~3M" };
  const bad = { ...good, bunban: "B" };
  const major = (code: string, courses: (typeof ROW)[]) => ({ code, name: code, order: 0, courses });
  const { majors, unread, total } = buildAll({
    source: "",
    semester: "2026-2",
    fetchedAt: "",
    majors: [major("V020", [good, { ...bad, juya: "새벽" }]), major("V022", [bad]), major("EMPTY", [])],
  });
  assert.deepEqual(majors.map((m) => [m.code, m.courses.length]), [["V020", 1]]);
  assert.deepEqual(unread.map((u) => [u.code, u.section]), [["V020008", "B"]]);
  assert.equal(total, 2);
});

test("학기는 한국 날짜로 정한다", () => {
  assert.equal(currentSemester(new Date("2026-12-25T00:00:00Z")), "2026-2");
  assert.equal(currentSemester(new Date("2026-12-31T16:00:00Z")), "2027-1"); // 한국은 1월 1일
  assert.equal(currentSemester(new Date("2026-06-30T14:59:00Z")), "2026-1");
  assert.equal(currentSemester(new Date("2026-06-30T15:00:00Z")), "2026-2");
});

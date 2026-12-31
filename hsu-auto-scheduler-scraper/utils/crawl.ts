import { HSUInfoExport, HSUInfoRawCourse } from "../type/HSUInfo/HSUInfoExport.type";

/*
 * 종정시의 공개 강의시간표에서 한 학기를 받는다. 로그인하지 않는다.
 *
 * 전공 목록을 한 번, 전공마다 강의를 한 번씩 받는다. 요청 사이를 2초 쉰다.
 * 학교가 요청을 막으면 다시 시도하지 않고 멈춘다 (CrawlBlocked). 우회하지 않는다.
 * 응답에 있던 칸이 없어지면 화면 구조가 바뀐 것으로 보고 멈춘다. 값이 빈 것은 정상일 수 있다.
 */

const URL_BASE = "https://info.hansung.ac.kr/jsp/haksa/siganpyo_aui_data.jsp";
const DELAY_MS = 2000;
const TRIES = 3;
const TIMEOUT_MS = 20_000;

const FIELDS: (keyof HSUInfoRawCourse)[] = [
  "kwamokcode",
  "kwamokname",
  "isugubun",
  "hakjum",
  "juya",
  "bunban",
  "haknean",
  "haknean_limit",
  "prof",
  "classroom",
  "plan",
  "bigo",
  "kwamok_gubun",
];

export class CrawlFailed extends Error {}
export class CrawlBlocked extends CrawlFailed {}

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
const decodeEntities = (text: string) =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) =>
    dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (ENTITIES[name] ?? whole),
  );

// 학교 응답은 <row> 안에 칸이 한 겹으로 있는 단순한 XML이라 여기서 바로 읽는다
const blocks = (xml: string, tag: string) =>
  [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => m[1]);

function field(block: string, tag: string, where: string): string {
  const m = block.match(new RegExp(`<${tag}(?:\\s*/>|>(?:\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*|([^<]*))</${tag}>)`));
  if (!m) throw new CrawlFailed(`응답에 ${tag} 칸이 없어요 (${where})`);
  return m[1] ?? decodeEntities(m[2] ?? "");
}

export function decode(body: ArrayBuffer): string {
  const text = new TextDecoder("euc-kr").decode(body).trim();
  if (text.includes("Request Rejected")) throw new CrawlBlocked("학교가 요청을 막았어요");
  const root = text.replace(/^<\?xml[^>]*\?>\s*/, "").match(/^<(\w+)/)?.[1];
  if (root !== "root" && root !== "rows") throw new CrawlFailed(`강의시간표가 아닌 응답이 왔어요: <${root}>`);
  if (!new RegExp(`</${root}>$|^(?:<\\?xml[^>]*\\?>\\s*)?<${root}\\s*/>$`).test(text)) {
    throw new CrawlFailed("응답이 중간에 끊겼어요");
  }
  return text;
}

export const parseMajors = (xml: string) =>
  blocks(xml, "item")
    .map((item) => ({
      code: field(item, "tcd", "전공 목록").trim(),
      // "[P012] 영미언어정보트랙"처럼 앞에 코드가 붙어 온다
      name: field(item, "tnm", "전공 목록").trim().replace(/^\[[^\]]*\]\s*/, ""),
    }))
    .filter((major) => major.code);

export const parseCourses = (xml: string, where: string) =>
  blocks(xml, "row").map(
    (row) => Object.fromEntries(FIELDS.map((name) => [name, field(row, name, where)])) as HSUInfoRawCourse,
  );

type Options = {
  userAgent: string;
  delayMs?: number;
  fetcher?: typeof fetch;
  onProgress?: (message: string) => void;
};

export async function crawl(
  semester: string,
  { userAgent, delayMs = DELAY_MS, fetcher = fetch, onProgress = () => {} }: Options,
): Promise<HSUInfoExport> {
  const key = semester.replace("-", "");
  let last = 0;

  const post = async (query: string, form: Record<string, string>) => {
    for (let attempt = 1; ; attempt++) {
      // 다시 시도할 때는 두 배씩 더 쉰다
      const wait = last + delayMs * 2 ** (attempt - 1) - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      try {
        const res = await fetcher(URL_BASE + query, {
          method: "POST",
          headers: { "User-Agent": userAgent },
          body: new URLSearchParams(form),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if ([401, 403, 429].includes(res.status)) throw new CrawlBlocked(`학교가 요청을 막았어요 (HTTP ${res.status})`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return decode(await res.arrayBuffer());
      } catch (error) {
        if (error instanceof CrawlFailed) throw error;
        if (attempt === TRIES) {
          throw new CrawlFailed(`${TRIES}번 요청했지만 받지 못했어요 (${(error as Error).message}, ${JSON.stringify(form)})`);
        }
      }
    }
  };

  const majors = parseMajors(await post("?gubun=jungonglist", { syearhakgi: key }));
  const out: HSUInfoExport = { source: URL_BASE, semester, fetchedAt: new Date().toISOString(), majors: [] };
  for (const [i, major] of majors.entries()) {
    const xml = await post("", { gubun: "history", syearhakgi: key, sjungong: major.code });
    const courses = parseCourses(xml, major.name);
    out.majors.push({ ...major, order: i, courses });
    onProgress(`${i + 1}/${majors.length} ${major.name}: ${courses.length}개`);
  }
  return out;
}

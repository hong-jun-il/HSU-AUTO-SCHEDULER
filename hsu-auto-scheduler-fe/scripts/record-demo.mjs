// README 데모 녹화 스크립트. fastapi·be·fe 서버를 띄운 뒤 실행한다.
//   node scripts/record-demo.mjs [desktop|mobile]   (생략하면 둘 다)
// 결과: docs/demo/<이름>.mp4, docs/demo/<이름>.gif  (ffmpeg 필요)
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE_URL = process.env.DEMO_URL ?? "http://localhost:3000";
const OUT_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../docs/demo",
);
const MAJOR = "[V024] 웹공학트랙";

// 개발 서버의 도구 버튼을 숨기고, 녹화에 안 잡히는 커서(모바일은 손가락 자국)를 그린다
function installOverlay(isMobile) {
  addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = `
      .tsqd-parent-container, nextjs-portal { display: none !important; }
      #demo-cursor { position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: none; }
      .demo-ripple { position: fixed; z-index: 2147483646; pointer-events: none; width: 44px; height: 44px;
        margin: -22px 0 0 -22px; border-radius: 50%; background: rgba(255,140,0,.45);
        border: 2px solid rgba(255,120,0,.9); animation: demo-ripple .55s ease-out forwards; }
      @keyframes demo-ripple { from { transform: scale(.35); opacity: 1 } to { transform: scale(1.15); opacity: 0 } }`;
    document.head.append(style);

    if (!isMobile) {
      const cursor = document.createElement("div");
      cursor.id = "demo-cursor";
      cursor.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l16 11-7 1.2L9.5 21z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
      cursor.style.transform = "translate(-100px,-100px)";
      document.documentElement.append(cursor);
      addEventListener(
        "mousemove",
        (e) => {
          cursor.style.transform = `translate(${e.clientX - 4}px,${e.clientY - 2}px)`;
        },
        true,
      );
    }

    addEventListener(
      "pointerdown",
      (e) => {
        const ripple = document.createElement("div");
        ripple.className = "demo-ripple";
        ripple.style.left = `${e.clientX}px`;
        ripple.style.top = `${e.clientY}px`;
        document.documentElement.append(ripple);
        setTimeout(() => ripple.remove(), 600);
      },
      true,
    );
  });
}

async function startRecording(page, size, scale) {
  const dir = mkdtempSync(join(tmpdir(), "hsu-demo-"));
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const file = join(dir, `${String(frames.length).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
    frames.push({ file, time: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 95,
    maxWidth: size.width * scale,
    maxHeight: size.height * scale,
  });

  return async () => {
    const endTime = Date.now() / 1000;
    await cdp.send("Page.stopScreencast");
    // 화면이 바뀔 때만 프레임이 오므로, 다음 프레임까지의 간격을 길이로 준다
    const list = frames.map(({ file, time }, i) => {
      const next = frames[i + 1]?.time ?? Math.max(endTime, time + 0.05);
      return `file '${file}'\nduration ${Math.max(next - time, 0.001).toFixed(4)}`;
    });
    list.push(`file '${frames.at(-1).file}'`);
    const listFile = join(dir, "frames.txt");
    writeFileSync(listFile, list.join("\n"));
    return { dir, listFile, count: frames.length };
  };
}

function encode(name, { dir, listFile, count }, { mp4Width, gifWidth, gifFps }) {
  mkdirSync(OUT_DIR, { recursive: true });
  const mp4 = join(OUT_DIR, `${name}.mp4`);
  const gif = join(OUT_DIR, `${name}.gif`);
  const run = (...args) =>
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], {
      stdio: "inherit",
    });

  run(
    "-f", "concat", "-safe", "0", "-i", listFile,
    "-vf", `fps=30,scale=${mp4Width}:-2:flags=lanczos,format=yuv420p`,
    "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-movflags", "+faststart",
    mp4,
  );
  run(
    "-i", mp4,
    "-vf",
    `fps=${gifFps},scale=${gifWidth}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
    gif,
  );
  rmSync(dir, { recursive: true });
  console.log(`${name}: 프레임 ${count}장 → ${mp4}, ${gif}`);
}

async function openPage(browser, options) {
  const context = await browser.newContext({ locale: "ko-KR", ...options });
  await context.addInitScript(installOverlay, Boolean(options.isMobile));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  // confirm 창은 녹화에 안 잡힌다. 바로 확인을 누른다
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(`${BASE_URL}/timetable`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  return page;
}

const center = async (locator) => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

// scrollIntoView 는 바깥 화면까지 같이 밀어서, 가장 가까운 스크롤 영역만 움직인다
const scrollToCenter = (locator) =>
  locator.evaluate((el) => {
    let box = el.parentElement;
    while (!/auto|scroll/.test(getComputedStyle(box).overflowY)) {
      box = box.parentElement;
    }
    const a = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    box.scrollBy({
      top: a.top + a.height / 2 - (b.top + b.height / 2),
      behavior: "smooth",
    });
  });

async function desktop(browser) {
  const size = { width: 1280, height: 800 };
  const page = await openPage(browser, { viewport: size, deviceScaleFactor: 2 });
  const pause = (ms) => page.waitForTimeout(ms);

  let at = { x: 640, y: 300 };
  const moveTo = async (target, ms = 550) => {
    const from = at;
    const start = Date.now();
    for (let t = 0; t < 1; ) {
      t = Math.min((Date.now() - start) / ms, 1);
      const k = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      await page.mouse.move(
        from.x + (target.x - from.x) * k,
        from.y + (target.y - from.y) * k,
      );
      await pause(12);
    }
    at = target;
  };
  const hover = async (locator, ms) => moveTo(await center(locator), ms);
  const click = async (locator, ms) => {
    await hover(locator, ms);
    await pause(120);
    await page.mouse.click(at.x, at.y);
  };
  // 네이티브 select 목록은 녹화에 안 잡히므로, 누른 표시를 낸 뒤 값을 바꾼다
  const select = async (name, option) => {
    const box = page.locator(`select[name="${name}"]`);
    await hover(box, 350);
    await box.dispatchEvent("pointerdown", { clientX: at.x, clientY: at.y });
    await pause(150);
    await box.selectOption(option);
    await pause(300);
  };
  const wheel = async (dx, dy, steps) => {
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(dx / steps, dy / steps);
      await pause(25);
    }
  };

  await page.mouse.move(at.x, at.y);
  const stop = await startRecording(page, size, 2);
  await pause(400);

  await click(page.locator("button.create-timetable-btn"));
  await pause(1250);

  await select("major_id", { label: MAJOR });
  await select("grade", "2");
  await select("day_or_night", "DAY");

  // 강의에 마우스를 올려 시간표에서 미리 보고 담는다
  const row = (code) => page.getByRole("row").filter({ hasText: code });
  await hover(row("V020007-A"), 450);
  await pause(550);
  await hover(row("V020008-A"), 350);
  await pause(550);
  await scrollToCenter(row("V024003-A"));
  await pause(700);
  await click(row("V024003-A"), 400);
  await pause(700);

  // 공강 요일
  await click(page.locator("#noClassDaysReadonlyInput"));
  await pause(400);
  await click(page.locator('form label:has(input[value="FRI"])'), 400);
  await pause(250);
  await click(page.getByRole("button", { name: "적용" }), 400);
  await pause(500);

  // 점심 보장은 필터 줄을 옆으로 밀어야 보인다
  await hover(page.locator("#max_credit"), 350);
  await wheel(0, 1400, 20);
  await pause(300);
  await click(page.locator("#has_lunch_break"), 400);
  await pause(500);
  if (!(await page.locator("#has_lunch_break").isChecked())) {
    throw new Error("점심 보장이 체크되지 않았습니다");
  }

  await click(page.getByRole("button", { name: "시간표 자동 생성" }));
  await page.getByText("추천 시간표", { exact: true }).waitFor();
  await pause(1200);

  const next = page.locator("div.fixed.cursor-pointer.rounded-full").last();
  for (let i = 0; i < 3; i++) {
    await click(next, i ? 60 : 450);
    await pause(850);
  }
  await click(page.getByRole("button", { name: "종합 요약" }));
  await pause(1400);
  await click(page.getByRole("button", { name: "시간표 선택" }));
  await pause(800);

  // 시트를 닫고 완성된 시간표를 보여준다
  await click(page.locator("button:has(svg).absolute.rounded-t-lg"));
  await moveTo({ x: 1180, y: 420 }, 700);
  await pause(1800);

  encode("desktop", await stop(), { mp4Width: 1920, gifWidth: 1000, gifFps: 12 });
}

async function mobile(browser) {
  const size = { width: 390, height: 844 };
  const page = await openPage(browser, {
    viewport: size,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const pause = (ms) => page.waitForTimeout(ms);
  const tap = async (locator) => {
    const { x, y } = await center(locator);
    await page.touchscreen.tap(x, y);
  };
  const select = async (name, option) => {
    const box = page.locator(`select[name="${name}"]`);
    const { x, y } = await center(box);
    await box.dispatchEvent("pointerdown", { clientX: x, clientY: y });
    await pause(250);
    await box.selectOption(option);
    await pause(450);
  };

  const stop = await startRecording(page, size, 2);
  await pause(600);
  await tap(page.locator("button.create-timetable-btn"));
  await pause(1500);

  await tap(page.getByText("상세 필터"));
  await pause(700);
  await select("major_id", { label: MAJOR });
  await select("grade", "2");
  await select("day_or_night", "DAY");
  await tap(page.getByText("상세 필터"));
  await pause(700);

  const card = page.locator("li").filter({ hasText: "V024003-A" });
  // 화면 밖 카드는 자리값 높이라서, 한 번 밀고 실제 높이가 잡힌 뒤 위치를 다시 맞춘다
  for (let i = 0; i < 2; i++) {
    await scrollToCenter(card);
    await pause(600);
  }
  await tap(card.locator("h3"));
  await pause(900);
  await tap(card.getByRole("button", { name: "시간표에 추가" }));
  await pause(900);

  await tap(page.getByText("상세 필터"));
  await pause(600);
  const generate = page.getByRole("button", { name: "시간표 자동 생성" });
  await scrollToCenter(generate);
  await pause(700);
  await tap(generate);
  await page.getByText("추천 시간표", { exact: true }).waitFor();
  await pause(1400);

  const next = page.locator("div.fixed.cursor-pointer.rounded-full").last();
  for (let i = 0; i < 2; i++) {
    await tap(next);
    await pause(1100);
  }
  await tap(page.getByRole("button", { name: "시간표 선택" }));
  await pause(700);
  await tap(page.locator("button:has(svg).absolute.rounded-t-lg"));
  await pause(2400);

  encode("mobile", await stop(), { mp4Width: 780, gifWidth: 390, gifFps: 12 });
}

const scenarios = { desktop, mobile };
const only = process.argv[2];
const browser = await chromium.launch();
try {
  for (const [name, record] of Object.entries(scenarios)) {
    if (!only || only === name) await record(browser);
  }
} finally {
  await browser.close();
}

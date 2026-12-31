// 1~6월은 1학기, 7~12월은 2학기. 새 학기 시간표가 아직 안 나왔으면 수집기가 아무것도 바꾸지 않는다
export function currentSemester(now: Date): string {
  const [year, month] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric" })
    .formatToParts(now)
    .filter((part) => part.type !== "literal")
    .map((part) => Number(part.value));
  return `${year}-${month <= 6 ? 1 : 2}`;
}

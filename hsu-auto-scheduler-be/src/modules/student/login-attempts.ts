/** 한 학번으로 이만큼 틀리면 잠시 막는다 */
export const MAX_FAILURES = 5;
export const BLOCK_MS = 10 * 60 * 1000;

/**
 * 학번마다 최근에 틀린 때를 기억한다. 남의 학번에 비밀번호를 여러 번 넣어 보는 데 이 서버가 쓰이지 않게 한다.
 * 메모리에만 두고 10분이 지나면 지운다.
 */
export class LoginAttempts {
  private readonly failures = new Map<string, number[]>();

  blocked(id: string, now = Date.now()): boolean {
    return this.recent(id, now).length >= MAX_FAILURES;
  }

  fail(id: string, now = Date.now()): void {
    for (const key of [...this.failures.keys()]) this.recent(key, now);
    this.failures.set(id, [...this.recent(id, now), now]);
  }

  succeed(id: string): void {
    this.failures.delete(id);
  }

  private recent(id: string, now: number): number[] {
    const times = (this.failures.get(id) ?? []).filter(
      (time) => now - time < BLOCK_MS,
    );
    if (times.length > 0) this.failures.set(id, times);
    else this.failures.delete(id);
    return times;
  }
}

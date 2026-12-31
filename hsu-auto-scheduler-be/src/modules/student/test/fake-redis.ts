import { SessionClient, SessionStore } from '../session-store';

/** 메모리에 두는 가짜 Redis. 기한은 적어 두기만 한다 */
export function fakeRedis() {
  const values = new Map<string, string>();
  const sets = new Map<string, Set<string>>();
  const ttls = new Map<string, number>();
  const state = { down: false };
  const guard = <A extends unknown[], T>(work: (...args: A) => T) =>
    jest.fn((...args: A) =>
      state.down
        ? Promise.reject(new Error('down'))
        : Promise.resolve(work(...args)),
    );
  const client = {
    ping: guard(() => 'PONG'),
    get: guard((key: string) => values.get(key) ?? null),
    set: guard((key: string, value: string, _: 'EX', ttl: number) => {
      values.set(key, value);
      ttls.set(key, ttl);
      return 'OK';
    }),
    del: guard((...keys: string[]) => {
      keys.forEach((key) => (values.delete(key), sets.delete(key)));
      return keys.length;
    }),
    expire: guard((key: string, ttl: number) => (ttls.set(key, ttl), 1)),
    sadd: guard((key: string, member: string) => {
      sets.set(key, (sets.get(key) ?? new Set<string>()).add(member));
      return 1;
    }),
    srem: guard((key: string, member: string) =>
      Number(sets.get(key)?.delete(member) ?? false),
    ),
    smembers: guard((key: string) => [...(sets.get(key) ?? [])]),
  } as unknown as SessionClient;
  class FakeStore extends SessionStore {
    protected connect() {
      return client;
    }
  }
  return { store: new FakeStore(), values, sets, ttls, state };
}

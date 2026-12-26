import { HttpException } from '@nestjs/common';
import { SessionStore } from '../session-store';
import { fakeRedis } from './fake-redis';

const data = { name: '김가상', record: { courses: [] } };
const WEEK = 7 * 24 * 60 * 60;

const status = (promise: Promise<unknown>) =>
  promise.then(
    () => 200,
    (error: HttpException) => error.getStatus(),
  );

describe('SessionStore', () => {
  it('토큰으로 학생을 찾고, 쓸 때마다 7일을 다시 늘린다', async () => {
    const { store, ttls } = fakeRedis();
    const token = await store.create('1', data);
    ttls.forEach((_, key) => ttls.set(key, 10));
    expect(await store.find(token)).toEqual({ token, studentId: '1', data });
    expect(ttls.size).toBe(3);
    expect([...ttls.values()].every((ttl) => ttl === WEEK)).toBe(true);
  });

  it('토큰을 그대로 두지 않는다', async () => {
    const { store, values } = fakeRedis();
    const token = await store.create('1', data);
    expect(JSON.stringify([...values])).not.toContain(token);
  });

  it('모르는 토큰이나 이수내역이 사라진 토큰은 로그인하지 않은 것이다', async () => {
    const { store, values } = fakeRedis();
    expect(await store.find('x'.repeat(43))).toBeNull();
    const token = await store.create('1', data);
    values.delete('scheduler:student:1');
    expect(await store.find(token)).toBeNull();
  });

  it('마지막 기기에서 로그아웃하면 이름과 이수 과목도 지운다', async () => {
    const { store, values } = fakeRedis();
    const phone = await store.create('1', data);
    const laptop = await store.create('1', data);
    await store.drop((await store.find(phone))!);
    expect(await store.find(phone)).toBeNull();
    expect(await store.find(laptop)).not.toBeNull();
    await store.drop((await store.find(laptop))!);
    expect(values.size).toBe(0);
  });

  it('지우면 모든 기기에서 로그아웃하고 다른 학생은 그대로다', async () => {
    const { store } = fakeRedis();
    const mine = [await store.create('1', data), await store.create('1', data)];
    const other = await store.create('2', data);
    await store.dropStudent('1');
    expect(await store.find(mine[0])).toBeNull();
    expect(await store.find(mine[1])).toBeNull();
    expect(await store.find(other)).not.toBeNull();
  });

  it('Redis에 닿지 못하면 로그인이 풀린 것이 아니라 503이다', async () => {
    const { store, state } = fakeRedis();
    const token = await store.create('1', data);
    state.down = true;
    expect(await status(store.find(token))).toBe(503);
    expect(await status(store.ping())).toBe(503);
  });

  it('REDIS_URL이 없으면 503이다', async () => {
    delete process.env.REDIS_URL;
    expect(await status(new SessionStore().ping())).toBe(503);
  });
});

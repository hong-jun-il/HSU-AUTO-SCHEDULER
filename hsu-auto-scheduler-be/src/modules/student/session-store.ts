import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import Redis from 'ioredis';
import { failure } from './failure';

/** 로그인해 있는 동안만 두는 것. 이름과 이수 과목은 DB에 넣지 않고 여기에만 있다 */
export type SessionData = { name: string; record: unknown };
export type Session = { token: string; studentId: string; data: SessionData };

const DAY = 24 * 60 * 60;
const ttl = () => (Number(process.env.SESSION_DAYS) || 7) * DAY;

const PREFIX = 'scheduler:';
/** 토큰은 그대로 두지 않는다. Redis를 들여다봐도 남의 로그인을 쓸 수 없다 */
const sessionKey = (token: string) =>
  `${PREFIX}session:${createHash('sha256').update(token).digest('hex')}`;
const dataKey = (studentId: string) => `${PREFIX}student:${studentId}`;
const sessionsKey = (studentId: string) => `${PREFIX}sessions:${studentId}`;

/** SessionStore가 쓰는 Redis 명령. 검사에서는 가짜를 넣는다 */
export type SessionClient = Pick<
  Redis,
  'ping' | 'get' | 'set' | 'del' | 'expire' | 'sadd' | 'srem' | 'smembers'
>;

/**
 * 로그인한 학생을 Redis에 둔다. 마지막으로 쓴 뒤 7일(SESSION_DAYS)이 지나거나 로그아웃하면 지워진다.
 * Redis는 디스크에 쓰지 않게 띄우므로(docker-compose) 다시 뜨면 모두 사라지고, 그러면 다시 로그인하면 된다.
 * Redis에 닿지 못하면 로그인이 풀린 것(401)이 아니라 503으로 알린다. 시간표 등 다른 기능은 그대로 된다.
 */
@Injectable()
export class SessionStore implements OnModuleDestroy {
  private readonly logger = new Logger(SessionStore.name);
  private readonly client: SessionClient | null;

  constructor() {
    this.client = this.connect();
  }

  onModuleDestroy() {
    if (this.client instanceof Redis) this.client.disconnect();
  }

  ping(): Promise<void> {
    return this.run(async (client) => void (await client.ping()));
  }

  /** 학생을 넣고 그 학생만 아는 토큰을 돌려준다 */
  create(studentId: string, data: SessionData): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    return this.run(async (client) => {
      await client.set(dataKey(studentId), JSON.stringify(data), 'EX', ttl());
      await client.sadd(sessionsKey(studentId), sessionKey(token));
      await client.expire(sessionsKey(studentId), ttl());
      await client.set(sessionKey(token), studentId, 'EX', ttl());
      return token;
    });
  }

  /** 토큰의 학생. 쓸 때마다 기한을 다시 늘린다 */
  find(token: string): Promise<Session | null> {
    return this.run(async (client) => {
      const studentId = await client.get(sessionKey(token));
      if (!studentId) return null;
      const data = await client.get(dataKey(studentId));
      if (!data) return null;
      await Promise.all(
        [sessionKey(token), dataKey(studentId), sessionsKey(studentId)].map(
          (key) => client.expire(key, ttl()),
        ),
      );
      return { token, studentId, data: JSON.parse(data) as SessionData };
    });
  }

  /** 이 기기에서 로그아웃한다. 로그인한 기기가 더 없으면 이름과 이수 과목도 지운다 */
  drop({ token, studentId }: Session): Promise<void> {
    return this.run(async (client) => {
      const key = sessionKey(token);
      await client.del(key);
      await client.srem(sessionsKey(studentId), key);
      const others = await client.smembers(sessionsKey(studentId));
      const alive = await Promise.all(others.map((other) => client.get(other)));
      if (!alive.some(Boolean)) {
        await client.del(dataKey(studentId), sessionsKey(studentId));
      }
    });
  }

  /** 모든 기기의 로그인과 이름, 이수 과목을 지운다 */
  dropStudent(studentId: string): Promise<void> {
    return this.run(async (client) => {
      const keys = await client.smembers(sessionsKey(studentId));
      await client.del(...keys, dataKey(studentId), sessionsKey(studentId));
    });
  }

  protected connect(): SessionClient | null {
    const url = process.env.REDIS_URL;
    if (!url) {
      this.logger.warn('REDIS_URL이 없어 이수내역 불러오기를 쓸 수 없습니다');
      return null;
    }
    const client = new Redis(url, {
      connectTimeout: 2000,
      commandTimeout: 2000,
      maxRetriesPerRequest: 1,
    });
    // 듣는 곳이 없으면 끊길 때마다 오류를 통째로 찍는다
    client.on('error', (error: Error) =>
      this.logger.warn(`Redis: ${error.message}`),
    );
    return client;
  }

  private async run<T>(work: (client: SessionClient) => Promise<T>) {
    if (!this.client) throw failure('UNAVAILABLE');
    try {
      return await work(this.client);
    } catch (error) {
      // 이유만 적는다. 명령에는 이수내역이 들어 있다
      this.logger.warn(`Redis: ${(error as Error).message}`);
      throw failure('UNAVAILABLE');
    }
  }
}

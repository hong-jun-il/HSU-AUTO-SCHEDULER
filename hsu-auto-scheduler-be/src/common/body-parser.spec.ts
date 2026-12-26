import { Body, Controller, Post } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AddressInfo } from 'net';
import { useBodyParsers } from './body-parser';

@Controller()
class EchoController {
  @Post(['crawler/sync-semester', 'schedule/get-courses'])
  size(@Body() body?: { text?: string }) {
    return { size: body?.text?.length ?? null };
  }
}

describe('useBodyParsers', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [EchoController],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    useBodyParsers(app);
    await app.listen(0);
  });
  afterAll(() => app.close());

  const send = async (path: string, size: number) => {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const response = await fetch(`http://localhost:${port}/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'a'.repeat(size) }),
    });
    const body = (await response.json()) as { size?: number };
    return [response.status, body.size];
  };

  it('수집 요청은 큰 본문도 받는다', async () => {
    expect(await send('crawler/sync-semester', 3_000_000)).toEqual([
      201, 3_000_000,
    ]);
  });

  it('다른 요청의 본문도 읽고, 한도는 그대로다', async () => {
    expect(await send('schedule/get-courses', 10)).toEqual([201, 10]);
    expect((await send('schedule/get-courses', 200_000))[0]).toBe(413);
  });
});

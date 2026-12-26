import { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';

/**
 * 한 학기 전체를 보내는 수집 요청(2MB쯤)만 한도를 10MB로 두고, 나머지는 기본(100KB)으로 둔다.
 * json()을 하나라도 직접 등록하면 Nest가 기본 해석기를 등록하지 않으므로, 나머지 요청 몫도 여기서 등록한다.
 */
export function useBodyParsers(app: NestExpressApplication): void {
  app.use('/crawler/sync-semester', json({ limit: '10mb' }));
  app.useBodyParser('json');
  app.useBodyParser('urlencoded', { extended: true });
}

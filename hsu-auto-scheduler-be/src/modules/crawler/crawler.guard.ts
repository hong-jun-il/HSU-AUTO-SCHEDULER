import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import { Request } from 'express';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * 강의 데이터를 바꾸는 요청은 수집기만 보낼 수 있다.
 * CRAWLER_TOKEN을 정하지 않은 서버에서는 아무도 보낼 수 없다.
 */
@Injectable()
export class CrawlerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const token = process.env.CRAWLER_TOKEN;
    const { authorization = '' } = context
      .switchToHttp()
      .getRequest<Request>().headers;

    if (
      !token ||
      !timingSafeEqual(digest(authorization), digest(`Bearer ${token}`))
    ) {
      throw new UnauthorizedException('수집기만 보낼 수 있는 요청입니다');
    }
    return true;
  }
}

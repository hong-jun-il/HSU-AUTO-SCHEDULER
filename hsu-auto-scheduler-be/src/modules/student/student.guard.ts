import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { failure } from './failure';
import { Session, SessionStore } from './session-store';

type StudentRequest = Request & { session: Session };

/** 이수내역을 불러올 때 받은 토큰이 있어야 한다. 학번만으로는 들어올 수 없다 */
@Injectable()
export class StudentGuard implements CanActivate {
  constructor(private readonly sessions: SessionStore) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StudentRequest>();
    const token = /^Bearer ([\w-]{20,100})$/.exec(
      request.headers.authorization ?? '',
    )?.[1];
    const session = token ? await this.sessions.find(token) : null;
    if (!session) throw failure('LOGIN_REQUIRED');
    request.session = session;
    return true;
  }
}

export const CurrentSession = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<StudentRequest>().session,
);

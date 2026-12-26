import { HttpException } from '@nestjs/common';

const FAILURES = {
  LOGIN_FAILED: [401, '학번이나 비밀번호가 맞지 않아요.'],
  LOGIN_REQUIRED: [401, '이수내역을 다시 불러와 주세요.'],
  TOO_MANY: [429, '여러 번 틀렸어요. 10분 뒤에 다시 해 주세요.'],
  UNSUPPORTED: [422, '아직 불러올 수 없는 학과예요.'],
  UNKNOWN_SEMESTER: [404, '강의시간표가 없는 학기예요.'],
  PORTAL_ERROR: [502, '종정시에서 불러오지 못했어요. 잠시 뒤에 해 주세요.'],
  UNAVAILABLE: [503, '지금은 저장할 수 없어요. 잠시 뒤에 해 주세요.'],
} as const;

export const failure = (code: keyof typeof FAILURES) =>
  new HttpException({ code, message: FAILURES[code][1] }, FAILURES[code][0]);

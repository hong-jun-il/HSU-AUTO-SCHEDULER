import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { useBodyParsers } from './common/body-parser';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // nginx가 알려 준 학생의 주소로 요청 수를 센다. 없으면 모든 학생이 nginx 한 사람으로 세어진다
  app.set('trust proxy', 'uniquelocal');

  useBodyParsers(app);

  app.enableCors({
    origin: '*',
    credentials: true,
  });

  const port = process.env.NESTJS_PORT ?? 5000;
  await app.listen(port, () => {
    console.log(`${port}에서 실행중`);
  });
}
bootstrap();

# 매일 강의시간표를 받아 백엔드와 맞추는 컨테이너 (docker-compose.prod.yml의 collector)
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
# 크론 시각을 한국 시간으로 읽으려면 tzdata가 있어야 한다
RUN apk add --no-cache tzdata
ENV TZ=Asia/Seoul NODE_ENV=production CRON_SCHEDULE="0 5 * * *"
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY docker-entrypoint.sh ./
CMD ["sh", "./docker-entrypoint.sh"]

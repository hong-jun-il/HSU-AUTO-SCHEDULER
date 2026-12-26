// 백엔드의 /crawler/* 는 이 토큰이 있어야 받는다
export const crawlerHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${process.env.CRAWLER_TOKEN ?? ""}`,
});

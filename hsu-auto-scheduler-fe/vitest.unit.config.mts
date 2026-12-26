import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// 화면 없이 계산만 확인하는 검사. 스토리북 검사는 vitest.config.ts에 있다
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"] },
});

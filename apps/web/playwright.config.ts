import { defineConfig } from "@playwright/test";
/** Membutuhkan API, database, dan web yang sudah berjalan. Lihat README. */
export default defineConfig({
  testDir: "tests/e2e", timeout: 60000, workers: 1, reporter: "list",
  use: { baseURL: process.env.E2E_URL ?? "http://localhost:3000", locale: "id-ID", timezoneId: "Asia/Jakarta", reducedMotion: "reduce", screenshot: "only-on-failure", launchOptions: { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox", ...(process.env.CAMERA_FEED ? ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${process.env.CAMERA_FEED}`] : [])] } },
});

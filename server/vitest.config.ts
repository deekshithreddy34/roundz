import { defineConfig } from "vitest/config";

/** Tests run against a separate database (roundz_test) and Redis db 15, never the dev data. */
export default defineConfig({
  test: {
    environment: "node",
    globalSetup: ["./test/global-setup.ts"],
    setupFiles: ["./test/setup.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://roundz:roundz@localhost:5432/roundz_test",
      REDIS_URL: "redis://localhost:6379/15",
      JWT_SECRET: "test-secret-test-secret-1234",
      GOOGLE_CLIENT_ID: "web-client.apps.googleusercontent.com",
      GOOGLE_CLIENT_IDS: "android-client.apps.googleusercontent.com",
      APPLE_CLIENT_IDS: "app.roundz.mobile",
      ADMIN_EMAILS: "admin@test.local",
      DEV_LOGIN: "true",
      STORAGE: "local",
      INTRO_SECONDS: "3",
      SWIPE_SECONDS: "3",
      CLIENT_ORIGIN: "https://roundz.test",
    },
  },
});

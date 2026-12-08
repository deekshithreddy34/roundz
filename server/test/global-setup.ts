import { execSync } from "node:child_process";

/** Brings the test database schema up to date once per run. */
export default function setup() {
  execSync("npx tsx prisma/prepare.ts && npx prisma db push --skip-generate", {
    stdio: "ignore",
    env: { ...process.env, DATABASE_URL: "postgresql://roundz:roundz@localhost:5432/roundz_test" },
  });
}

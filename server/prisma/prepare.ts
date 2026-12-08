/*
  Runs before `prisma db push` on deploy.

  `db push` refuses to add a unique index to a table that already has rows unless it is forced with
  --accept-data-loss, which would also let it drop columns. So the few changes it would refuse are
  made here first, in a way that is safe to run on every start. After this, `db push` sees nothing to
  change for them.
*/
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
try {
  // Usernames and dates of birth (Dec 2026). New columns start empty, so nothing can clash.
  await prisma.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "username" TEXT`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "birthDate" DATE`);
  await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User"("username")`);
} catch (err) {
  // A brand-new database has no "User" table yet; `db push` creates everything then.
  if (!String(err).includes('relation "User" does not exist')) throw err;
} finally {
  await prisma.$disconnect();
}

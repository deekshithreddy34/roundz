import { prisma } from "./db.js";

/** Everyone this person has blocked or been blocked by. */
export async function blockedIds(userId: string): Promise<string[]> {
  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true },
  });
  return [...new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)))];
}

/** True if either has blocked the other. */
export async function isBlockedBetween(a: string, b: string): Promise<boolean> {
  const row = await prisma.block.findFirst({
    where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] },
    select: { blockerId: true },
  });
  return Boolean(row);
}

/** Have these two actually met (a round or a match)? You can only report or block someone you've met. */
export async function haveMet(a: string, b: string): Promise<boolean> {
  const pair = { OR: [{ userAId: a, userBId: b }, { userAId: b, userBId: a }] };
  const round = await prisma.round.findFirst({ where: pair, select: { id: true } });
  return Boolean(round);
}

import { createHash } from "node:crypto";
import { prisma } from "./db.js";
import { storage } from "./photos/storage.js";
import { live } from "./live/socket.js";

/**
 * Removes a member and everything tied to them: photos (files too), chats and messages,
 * rounds, matches, blocks and reports. Other people's accounts are untouched.
 */
/** One-way fingerprints of the ways someone signs in. */
export function identityHashes(u: { email?: string | null; googleId?: string | null; appleId?: string | null }) {
  const parts = [u.email && `email:${u.email.toLowerCase()}`, u.googleId && `google:${u.googleId}`, u.appleId && `apple:${u.appleId}`];
  return parts.filter((p): p is string => !!p).map((p) => createHash("sha256").update(p).digest("hex"));
}

/**
 * A new account from someone who was suspended and then deleted their account starts suspended too.
 * Their fingerprints move onto this account's own status, so it's checked once.
 */
export async function keepSuspended<T extends { id: string; status: string; email: string; googleId: string | null; appleId: string | null }>(user: T): Promise<T> {
  if (user.status === "REJECTED") return user;
  const hashes = identityHashes(user);
  const found = await prisma.suspendedIdentity.findMany({ where: { hash: { in: hashes } } });
  if (!found.length) return user;
  const [updated] = await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { status: "REJECTED", reviewedAt: new Date() } }),
    prisma.suspendedIdentity.deleteMany({ where: { hash: { in: hashes } } }),
  ]);
  return { ...user, status: updated.status };
}

export async function deleteAccount(userId: string) {
  await live.kick(userId).catch(console.error);
  const photos = await prisma.photo.findMany({ where: { userId }, select: { key: true } });
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { status: true, email: true, googleId: true, appleId: true } });
  const remember = me?.status === "REJECTED" ? identityHashes(me).map((hash) => ({ hash })) : [];
  const pair = { OR: [{ userAId: userId }, { userBId: userId }] };
  await prisma.$transaction([
    prisma.suspendedIdentity.createMany({ data: remember, skipDuplicates: true }),
    prisma.message.deleteMany({ where: { OR: [{ senderId: userId }, { match: pair }] } }),
    prisma.match.deleteMany({ where: pair }),
    prisma.round.deleteMany({ where: pair }),
    prisma.user.delete({ where: { id: userId } }), // photos, blocks and reports go with it
  ]);
  for (const p of photos) await storage.delete(p.key).catch(console.error);
}

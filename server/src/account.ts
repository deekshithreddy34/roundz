import { prisma } from "./db.js";
import { storage } from "./photos/storage.js";
import { live } from "./live/socket.js";

/**
 * Removes a member and everything tied to them: photos (files too), chats and messages,
 * rounds, matches, blocks and reports. Other people's accounts are untouched.
 */
export async function deleteAccount(userId: string) {
  await live.kick(userId).catch(console.error);
  const photos = await prisma.photo.findMany({ where: { userId }, select: { key: true } });
  const pair = { OR: [{ userAId: userId }, { userBId: userId }] };
  await prisma.$transaction([
    prisma.message.deleteMany({ where: { OR: [{ senderId: userId }, { match: pair }] } }),
    prisma.match.deleteMany({ where: pair }),
    prisma.round.deleteMany({ where: pair }),
    prisma.user.delete({ where: { id: userId } }), // photos, blocks and reports go with it
  ]);
  for (const p of photos) await storage.delete(p.key).catch(console.error);
}

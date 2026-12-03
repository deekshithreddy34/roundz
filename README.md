# Roundz (placeholder name)

Invite-only, scheduled rounds of one-on-one introductions. A mutual like opens a chat.

- `server/`: Express 5 + TypeScript + Prisma (Postgres)
- `client/`: React 19 + Vite + Tailwind 4
- `docker-compose.yml`: local Postgres and Redis

## Run locally

```powershell
docker compose up -d
cd server; npm install; npx prisma db push; npm run db:seed; npm run dev
cd client; npm install; npm run dev
```

Open http://localhost:5173. Admin page: http://localhost:5173/admin

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env` first.

## Google sign-in

1. Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID → Web application.
2. Authorized JavaScript origins: `http://localhost:5173` (add your real domain later).
3. Put the client ID in both `server/.env` (`GOOGLE_CLIENT_ID`) and `client/.env` (`VITE_GOOGLE_CLIENT_ID`).
4. Put your Gmail address in `ADMIN_EMAILS` in `server/.env`.

Until then, `DEV_LOGIN=true` shows a "sign in as any email" box for local testing. Turn it off in production.

## Weekly themes

A theme is data: colors, corner radius, two Google Fonts, optional artwork URLs and a tagline.
Create one in Admin → Themes, open Preview, then schedule a session with it in Admin → Sessions.
The site always shows the theme of the next (or live) session. Layout never changes between themes.
Starter themes (`npm run db:seed`) are all light and warm: Blush, Sage Sunday, Golden Hour, Lavender Letters.

## Rooms (live sessions)

`/room` during a live session. Join → placed in a room of up to 10 → paired with someone free who fits
(both want to meet each other's gender, never met before) → 60s intros, revealed together → 30s private
Like/Pass → mutual Like creates a match and a chat (`/matches`, `/chat/:id`). Otherwise both stay in the
room and get paired again.

- Live state is in Redis (`server/src/live/keys.ts`); rounds, matches and messages are in Postgres.
- `server/src/live/engine.ts` decides joins, pairing and how rounds end. `socket.ts` is the Socket.IO layer.
- Deadlines and "left the room" checks are swept from Redis, so they survive restarts and work with several servers.
- Timers: `INTRO_SECONDS` and `SWIPE_SECONDS` in `server/.env` (defaults 60 and 30).

### Test alone with bots

```powershell
cd server; npm run sim -- --men 3 --women 0 --like 0.7 --live 30
```

Creates a live session for 30 minutes if none is running, then starts bot members that join, write intros,
vote and reply in chat. Sign in as an approved test member and open `/room`. Ctrl+C stops the bots.

## Signup flow

Continue with Google → first name, gender, who they'd like to meet, 18+ → add 3 photos → status PENDING.
In Admin → Members → "To review" you see each person's 3 photos (click to zoom) and choose:

- **Approve**: only possible with 3 photos.
- **Better photos**: sends a note; the member replaces photos and taps "Send for review again".
- **Reject request**.

"Waiting on photos" lists people who signed up but haven't added 3 photos yet.

## Photos

- Uploads are checked and re-encoded on the server (`server/src/photos/service.ts`): at least 600px on the
  short side, cropped to 4:5 (1080×1350) around the face/subject, saved as WebP, with all metadata (including
  GPS) removed. The browser shrinks big photos before upload.
- Photos are never public. `/api/photos/:id` only serves them to the owner, admins, a matched partner, and the
  partner in a round that's in progress. Everyone else gets a 404.
- Storage: local disk (`server/uploads/`) by default. For production use S3 or Cloudflare R2 (R2 is cheaper,
  no egress fees). Set in `server/.env`:

  ```
  STORAGE=s3
  S3_BUCKET=...
  S3_REGION=auto            # "auto" for R2
  S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com   # leave empty for AWS S3
  S3_ACCESS_KEY_ID=...
  S3_SECRET_ACCESS_KEY=...
  ```

  Keep the bucket private; the API hands out signed links that expire after 60 seconds.

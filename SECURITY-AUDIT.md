# Roundz security audit: the phone app (Expo)

**Date:** 16 December 2026
**Scope:** the Expo phone app in `mobile/`, as it stands in the `feat/expo-app` working copy on this date. Some files in that working copy have changes that aren't committed yet, so a few line numbers may differ by a line or two from PR #14.

- **Not in scope:** the website (`client/`), by request.
- **Server code:** where an item depends on what the server does *for the app* (the app's login token, the socket token, photo links, the routes and socket events the app calls), I read the server code without changing it and cite it. Server items with no link to the app are marked N/A, with the reason.
- **What this is:** a report only. No code was changed.

---

## 0. Inventory (the app's side)

### HTTP calls the app makes
All of them go to `EXPO_PUBLIC_API_URL` + `/api`, defaulting to `https://roundz-api.onrender.com` (`mobile/src/api/config.ts:5`). They send `Authorization: Bearer <token>` when signed in (`mobile/src/api/client.ts:10-16`).

| Method | Path | Who may call it (server) |
|---|---|---|
| POST | `/auth/google`, `/auth/apple` (with `app: true`) | anyone (rate-limited) |
| POST | `/auth/email/start`, `/auth/email/verify` (hidden unless `EXPO_PUBLIC_EMAIL_SIGNIN=true`) | anyone (rate-limited) |
| POST | `/auth/logout` | anyone |
| GET | `/auth/socket-token`, `/auth/media-token` | signed in |
| GET / DELETE | `/me` | signed in |
| PUT | `/me/profile`, `/me/bio`, `/me/place`, `/me/location` | signed in |
| DELETE | `/me/location` | signed in |
| GET | `/me/username-check?name=` | signed in |
| GET | `/places?kind=&q=` | signed in |
| POST | `/me/photos` (multipart `photo`) | signed in |
| DELETE | `/me/photos/:id` | signed in |
| PUT | `/me/photos/order` | signed in |
| POST | `/me/resubmit` | signed in |
| GET | `/matches`, `/matches/:id/messages` | approved member |
| GET / POST / DELETE | `/blocks`, `/blocks/:userId` | approved member |
| POST | `/reports` | approved member |
| GET | `/sessions/next` | public |
| GET | `/api/photos/:id?mt=<media token>` (image loads) | owner, matched partner, live round partner, admin |

### Socket.IO
The connection is to `API_URL` over WebSocket only (`mobile/src/live/socket.ts:27-37`). Before each connect it fetches a fresh 2-minute socket token.
- **The app sends:** `room:join`, `room:leave`, `round:intro`, `round:vote`, `chat:send`.
- **The app listens for:** `state`, `room:count`, `round:ended`, `matches:changed`, `chat:message`, `connect`, `disconnect`, `connect_error`.

### Where user input enters the app
- **Text fields:** profile (name, username, birth date, bio), bio editor, place search, letter (intro), chat message, report details, email + 6-digit code (hidden), and typing "DELETE" to delete the account.
- **Photos:** from the system photo picker.
- **Location:** one-off GPS reading, only when the person taps.
- **Deep links:** the `roundz://` scheme (`mobile/app.config.ts:25`). Expo Router maps every screen to a link, e.g. `roundz://chat/<id>`.

### Files stored or served
- **Stored on the phone:**
  - The login token, in the iOS Keychain or Android Keystore via expo-secure-store (`mobile/src/api/token.ts:23,43`).
  - The resized photo, as a temporary JPEG before upload (`mobile/src/lib/image.ts:17-28`).
  - Image cache (expo-image).
- **Served:** photos come only from the server's access-checked `/api/photos/:id`.

### Settings read from the environment (all inlined into the app at build time)
- `EXPO_PUBLIC_API_URL`
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
- `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`
- `EXPO_PUBLIC_EMAIL_SIGNIN`
- `EXPO_PUBLIC_DEMO`
- `EAS_PROJECT_ID`, read by `app.config.ts` only, at build time

---

## 1. Secrets and settings

**1.1 Hard-coded secrets: ✅ PASS**
- I searched every tracked file under `mobile/`, in every commit that touches it, for API keys, private keys, connection strings, JWT secrets and passwords. Nothing was found.
- `mobile/.env.example` holds only blank placeholders plus the public API URL.
- The local `mobile/.env` holds a Google client ID. That is public by design, and the file is git-ignored (`mobile/.gitignore:44`).

**1.2 .gitignore and history (mobile/): ⚠️ PARTIAL**
- **Covered:** `.env`, `.env.*` (with `!.env.example`), `*.keystore`, `*.jks`, `*.p8`, `*.p12`, `*.key`, `*.pem`, `*.mobileprovision`, `*.apk`, `*.aab`, `*.ipa`, `RELEASE-TODO.md` (`mobile/.gitignore:15-19,31,44-51`).
- **History is clean:** the only env-like file ever added under `mobile/` is `.env.example`.
- **Missing:** `credentials.json` and `credentials/`, which EAS writes when you use local signing credentials and which contain the keystore password, plus `google-services.json` and `GoogleService-Info.plist`. None exist today, but nothing stops them being committed by accident.

**1.3 Public-prefix variables: ✅ PASS**

| Variable | Safe to be public? |
|---|---|
| `EXPO_PUBLIC_API_URL` | Yes: a public URL |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Yes: OAuth client IDs are public; Google protects them by package name + SHA-1 / bundle ID |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Yes: same as above; it also becomes the iOS URL scheme |
| `EXPO_PUBLIC_EMAIL_SIGNIN` | Yes: an on/off switch. The server also has to allow email sign-in. |
| `EXPO_PUBLIC_DEMO` | Yes: an on/off switch (see 9.4 for the build-time note) |

**1.4 Logs and error messages: ✅ PASS**
- There is no `console.*` call anywhere in `mobile/src` outside the demo code.
- Error text shown to people is the server's `error` message (`mobile/src/api/client.ts:21`) or Google's sign-in error with its code (`mobile/src/auth/signIn.ts:164`). Neither contains tokens.

**1.5 Source maps on the live website: N/A.** Website only. The app ships no public web build.

**1.6 Server refuses to start with missing settings: N/A.** Server start-up isn't part of the app. Related note: the server refuses to sign any token without a 16+ character `JWT_SECRET` (`server/src/auth.ts:8-12`), but it does so per request, not at start-up. That is for the server prompts.

## 2. Database

**2.1 Raw SQL from user input: N/A.** The app has no database. It only talks to the API.

**2.2 DATABASE_URL only on the server: ✅ PASS.** `DATABASE_URL` appears nowhere in `mobile/`.

**2.3 Account deletion removes everything: ⚠️ PARTIAL**
- **App side:** the app calls `DELETE /api/me` with `{ confirm: "DELETE" }`, then clears the token, media token, socket, cached queries and image memory (`mobile/src/auth/AuthProvider.tsx:61-71`).
- **Server side:** what gets deleted or anonymised (photos, letters, messages, matches, reports, location) is server work and was not traced here. Check it in prompt 5.

## 3. Sign-in and sessions

**3.1 Every member action is checked on the server: ✅ PASS** (for everything the app calls)
- **HTTP:** member routes sit behind `requireUser, requireMember` (`server/src/routes/member.ts:36`). Profile and photo routes use `requireUser` (`server/src/routes/photos.ts:42,57,66,78`).
- **Socket:** every connection must carry a valid session or socket token for an approved member with a finished profile and 3 photos (`server/src/live/socket.ts:64-71`).

**3.2 Protected by default: ⚠️ PARTIAL.**
- Protection is added per router or route (`memberRouter.use(...)`, `requireUser` on each photo route), not through one allowlist of public routes.
- Everything the app calls is protected today, but a new route only gets protection if someone remembers to add it.
- This is server design, for prompt 3.

**3.3 Admin routes checked on the server: N/A for the app.** The app has no admin screens. Note: `requireAdmin` checks `ADMIN_EMAILS` on the server (`server/src/auth.ts:128-134`).

**3.4 Not-yet-approved members are kept out: ✅ PASS.**
- **The app hides the tabs:** `mobile/src/app/(tabs)/_layout.tsx:11`.
- **The server enforces it:**
  - `requireMember` on member routes (`server/src/auth.ts:120-126`, `server/src/routes/member.ts:36`).
  - The socket refuses anyone who isn't a ready member (`server/src/live/socket.ts:69-71`), so seats, letters, votes and chat are all closed to them.

**3.5 Google and Apple tokens verified properly: ✅ PASS**
- **Google:** `google-auth-library` `verifyIdToken` with the audience list. This checks the signature, issuer and expiry (`server/src/routes/auth.ts:57,71`). A verified email is also required (`:76`).
- **Apple:** `jose.jwtVerify` against Apple's keys, with `issuer: "https://appleid.apple.com"` and the audience list (`server/src/routes/auth.ts:95,102`). Expiry is checked by `jose`.
- **The app** sends the raw ID token and nothing else (`mobile/src/auth/signIn.ts:73,136-139`).

**3.6 Login cookie: N/A.** The app doesn't use the cookie. It uses a Bearer token (`mobile/src/api/client.ts:14`).

**3.7 App token, socket token and media token: ❌ FAIL (MEDIUM)**
- **How long each lasts:**
  - Login token: 30 days (`server/src/auth.ts:15`).
  - Socket token: 2 minutes (`:23`).
  - Media token: 1 day (`:31`).
- **They can't stand in for each other:** each token carries a `use`. The API accepts only session tokens (`:37-44`, `:103`), photos accept only media tokens (`server/src/routes/photos.ts:95`), and the socket accepts session or socket tokens (`server/src/live/socket.ts:67`). A media token in a photo link therefore can't open the rest of the API. ✅
- **The problem: the 30-day app login token can't be revoked.**
  - Signing out deletes it from the phone (`mobile/src/auth/AuthProvider.tsx:63`).
  - But `POST /auth/logout` only clears the website cookie (`server/src/routes/auth.ts:249-252`).
  - There is no token version or deny-list, so a copy of the token keeps working for up to 30 days after sign-out.
  - The only way to kill it is to delete the account.
- See the FAIL details below.

**3.8 Email-code sign-in (hidden): ✅ PASS**
- Codes expire after 10 minutes (`server/src/routes/auth.ts:155`).
- They are single-use: deleted on success (`:225`) and after 5 wrong tries (`:156,217`).
- They are stored hashed and compared with `timingSafeEqual` (`:213`).
- Sending is limited: one code per 30 s per email (`:158`), 5 per hour per email, plus the shared login limiters (`:28-31`).
- In the app it stays hidden unless `EXPO_PUBLIC_EMAIL_SIGNIN === "true"` (`mobile/src/api/config.ts:14-16`).

## 4. Input checks and access to other people's data

**4.1 Server-side schema checks with limits: ⚠️ PARTIAL**
- **Checked:**
  - `chat:send`: Zod, 1–2000 characters (`server/src/live/socket.ts:213`).
  - Email and code: Zod (`server/src/routes/auth.ts:201`).
  - Apple body: Zod (`:100`).
  - Photo order: Zod (`server/src/routes/photos.ts:68`).
- **The app also limits fields** (this is not a security control): chat 2000 (`mobile/src/app/chat/[id].tsx:233`), letter 500 (`mobile/src/room/IntroStage.tsx:18`), name 40, username 31, bio 300, place 80, report 1000.
- **Not read in this pass:** the Zod schemas for `/me/profile`, `/me/bio`, `/me/place`, `/reports`, `round:intro` and `round:vote`, including username rules and ages 18–100. Check them in prompt 4.

**4.2 The acting user comes from the session: ✅ PASS**
- The app never sends its own user id.
- The server takes the user from the token: `res.locals.user` (`server/src/auth.ts:110`) and the socket's `user` (`server/src/live/socket.ts:68`).
- `userId` in the block and report bodies is the *other* person, which is correct.

**4.3 No reading other people's data by changing an id: ✅ PASS** (for everything the app calls)
- **Chat history:** returns 404 unless you're one of the two in the match and neither has blocked the other (`server/src/routes/member.ts:65-74`).
- **Sending a message:** has the same check (`server/src/live/socket.ts:219-226`).
- **Photos:** 404 unless the viewer is the owner, a matched partner, a live round partner or an admin, and not blocked (`server/src/routes/photos.ts:105-111`, `server/src/photos/service.ts:88-95`).
- **Deleting and reordering photos:** take the owner from the session (`server/src/routes/photos.ts:59,70`).

**4.3a Chat deep link puts an unchecked id into the API path: ❌ FAIL (LOW)**
- **Where:** `mobile/src/app/chat/[id].tsx:26,40,55`.
- **What happens:** the `id` from the link goes straight into the request path.
- **What it allows:** see the FAIL details below.

**4.4 Blocks enforced: ✅ PASS** (for the app's paths)
- **Photos:** `isBlockedBetween` blocks access (`server/src/photos/service.ts:90`).
- **Chat:** history (`server/src/routes/member.ts:71`) and sending (`server/src/live/socket.ts:223`) are refused.
- **Pairing:** whether blocked people can still be paired wasn't traced here; that's server work for prompt 4.

**4.5 Exact location never sent to another member: ✅ PASS**
- The round partner object contains only `distance: distanceBand(...)` (`server/src/live/engine.ts:594`), which returns bands like "Under 5 km away" (`server/src/nearby.ts:31-40`).
- Match partners get no location at all (`server/src/routes/member.ts:15-34`).
- On the phone, location is read once with permission and sent only to the server (`mobile/src/components/profile/LocationEditor.tsx:23-29`). Nothing runs in the background (`mobile/app.config.ts:62-63`).
- Note (not a failure): the app asks for `Accuracy.High` (`LocationEditor.tsx:28`). Distance bands don't need that, so the server stores a more exact position than it needs.

**4.6 No user text rendered as HTML: ✅ PASS**
- React Native `<Text>` never interprets HTML, and there is no WebView in the app.
- The only `innerHTML` is clearing the web-preview Google button container to `""` (`mobile/src/components/join/SignInButtons.tsx:43-44`).
- `react-native-svg`'s XML or CSS parsers (`SvgXml`, `SvgCss`, `SvgUri`) are never used.

**4.7 No GET request changes data: ✅ PASS** (for the app's calls)
- The app's GETs are `/me`, `/matches`, `/matches/:id/messages`, `/blocks`, `/sessions/next`, `/places`, `/me/username-check`, `/auth/socket-token`, `/auth/media-token` and photos.
- None of them changes data; the two token routes only issue short-lived tokens.

**4.8 Error responses don't leak internals: ⚠️ PARTIAL**
- The app shows only the server's `error` string (`mobile/src/api/client.ts:20-21`) and its own friendly text when offline (`:36`).
- Expo Router's default `ErrorBoundary` is used (`mobile/src/app/_layout.tsx:4`). It shows the JavaScript error *message* on screen if a screen crashes. That is not a secret, but a custom boundary with a plain sentence would be tidier.
- The server's own error handler wasn't read in this pass.

## 5. Packages (mobile/)

**5.1 npm audit: ⚠️ PARTIAL.** 25 moderate, 0 high, 0 critical.
- All 25 are in build and test tooling:
  - `glob` and `minimatch`, through `@expo/fingerprint` and Jest.
  - `css-what` and `css-select`, through `react-native-svg`'s CSS parser, which the app never calls (see 4.6).
- None is reachable from the running app as used, but they should be cleared when Expo and Jest ship updates.

**5.2 Fake, very new or misspelled packages: ✅ PASS.** Every direct dependency is a well-known package:
- Expo modules
- React / React Native and its usual libraries (Reanimated, Gesture Handler, Screens, Safe Area, SVG, worklets)
- `@react-native-google-signin/google-signin`
- `@tanstack/react-query`
- `socket.io-client`
- `three` and `@react-three/fiber`
- the `@expo-google-fonts/*` font packages

**5.3 Lockfile committed: ✅ PASS.** `mobile/package-lock.json` is tracked.

**5.4 Badly outdated sign-in, crypto or socket packages: ✅ PASS.** `npm outdated` reports nothing for `expo`, `expo-secure-store`, `expo-apple-authentication`, `@react-native-google-signin/google-signin` or `socket.io-client`.

**5.5 Unused packages: ✅ PASS.** Eight dependencies aren't imported by app code, but each is a required peer:
- `expo-gl`, `expo-asset`, `expo-file-system`: needed by the 3D seal and fonts.
- `expo-linking`, `expo-constants`, `react-native-screens`: needed by Expo Router.
- `expo-system-ui`, `react-dom`: needed by Expo and React.
- Removing any of them would break the build.

## 6. Rate limiting

**6.1 Which actions are limited: ⚠️ PARTIAL** (server-side, as the app sees it)
- **Limited:**
  - Sign-in (Google, Apple, email): `failedLoginLimiter` + `loginFloodLimiter` (`server/src/routes/auth.ts:28-31`).
  - Email codes: per email (`:155-158`, plus the 5-per-hour check).
  - Photo upload: 40 per hour (`server/src/routes/photos.ts:16`).
- **Not checked here:** username check, report, chat send, letters, votes. `chat:send` has no limit in the code I read (`server/src/live/socket.ts:212-233`). Prompt 6 should confirm.

**6.2 Limits stored in Redis, real client IP: ❌ FAIL (LOW)**
- **Real IP: ✅.** `trust proxy` is `1` (`server/src/app.ts:16`), which is right for Render's single proxy.
- **Email codes: ✅.** Their limits use Redis.
- **The problem:** none of the `express-rate-limit` limiters sets a `store`. That includes sign-in (`server/src/routes/auth.ts:28-31`) and photo upload (`server/src/routes/photos.ts:16`). They count in memory, so every restart or deploy resets them and each server copy counts separately. See F3.

## 7. CORS, cookies and headers

**7.1 CORS: N/A for the app.** Phones send no `Origin`, and the app uses a Bearer token, not cookies, so CORS doesn't protect or block the app. The origin list matters for the website (prompt 7).

**7.2 Security headers: N/A for the app.** A native app doesn't use them.

## 8. Photo uploads

**8.1 File type checked from contents; size and count enforced on the server: ✅ PASS**
- The server decodes every upload with `sharp` (`server/src/photos/service.ts:23-24`), so a file that isn't really an image fails, whatever its name or type.
- 15 MB and 1 file per request (`server/src/routes/photos.ts:14-15`).
- 3-photo count rule (`REQUIRED_PHOTOS`).
- The app's claimed `image/jpeg` type (`mobile/src/api/client.ts:53`) is not trusted.

**8.2 Hidden data (EXIF/GPS) removed: ✅ PASS**
- **On the phone:** the picker is asked for no EXIF (`mobile/src/components/PhotoManager.tsx:18`), and the photo is re-saved as a fresh JPEG (`mobile/src/lib/image.ts:17-24`).
- **On the server:** the photo is re-encoded to WebP without metadata (`server/src/photos/service.ts:20,33-36`).
- Note: if the phone can't decode a photo, it uploads the original (`mobile/src/lib/image.ts:25-27`), so the server's re-encode is the real guarantee. It is in place.

**8.3 Random file names, private files, right content type: ✅ PASS**
- Keys are `photos/<userId>/<randomUUID>.webp` (`server/src/photos/service.ts:49`).
- Files are served only through the access check, with `image/webp` and `private, no-cache` (`server/src/routes/photos.ts:105-122`). S3 links are signed and last 60 s (`server/src/photos/storage.ts:55`).
- `nosniff` on that response wasn't checked here (prompt 7).

**8.4 Uploads can never be served as HTML or SVG: ✅ PASS.** Everything stored is the server's own WebP output (`server/src/photos/service.ts:33-36,50`). The original bytes are never stored or served.

## 9. Phone apps

**9.1 Tokens in secure storage: ✅ PASS**
- **On phones:** `expo-secure-store` (Keychain / Keystore) (`mobile/src/api/token.ts:23,43`).
- **Not in backups:** the generated Android manifest uses expo-secure-store's backup rules (`secure_store_backup_rules` / `secure_store_data_extraction_rules`, from `expo config --type introspect`), so the token isn't copied into cloud backups.
- **Kept only in memory:** the media token (`mobile/src/api/photos.ts:12`) and the socket token.
- localStorage is used only by the browser preview (`token.ts:18,37`), which isn't shipped.

**9.2 No plain HTTP in release builds: ⚠️ PARTIAL**
- **Android: ✅.** The generated release manifest has no `usesCleartextTraffic`, so Android blocks plain HTTP.
- **App defaults:** the API URL defaults to `https://` (`mobile/src/api/config.ts:5`), and the socket uses `wss://` from it.
- **iOS: needs checking.** `app.config.ts` sets no App Transport Security rule (`mobile/app.config.ts:31-36`).
  - Expo's offline config preview fills in `NSAllowsArbitraryLoads: true` (`node_modules/@expo/config-plugins/build/plugins/withIosBaseMods.js:136-143`), which would allow plain HTTP.
  - The real value comes from the iOS template EAS downloads at build time, so check it in a prebuilt or EAS build.
  - Better: pin it in `app.config.ts` (`ios.infoPlist.NSAppTransportSecurity = { NSAllowsArbitraryLoads: false }`) so it can't drift. This is a quick win.

**9.3 Deep links can't sign someone in or open another person's data: ✅ PASS** (with the LOW issue in 4.3a)
- No screen reads a token or user id from a link. Sign-in only happens through Google or Apple sheets, or the hidden email code.
- `roundz://chat/<id>` can only open a chat the server says you're part of (`server/src/routes/member.ts:71`).
- The Google iOS URL scheme (`mobile/app.config.ts:14-19,52`) is consumed by the Google SDK only.

**9.4 No secrets in the app bundle: ✅ PASS**
- Only the `EXPO_PUBLIC_*` values in 1.3 are inlined, and all are public by design.
- The demo server (`mobile/src/demo/server.ts`) holds only made-up people and runs only when `EXPO_PUBLIC_DEMO === "true"` (`:13`).
- Hardening idea (not a failure): fail the build if `EXPO_PUBLIC_DEMO=true` in the `production` EAS profile, so a demo build can't reach the store by mistake.

---

## FAIL details

### F1: The app's 30-day login token can't be revoked (3.7)
- **Severity:** MEDIUM
- **Where:** `server/src/auth.ts:15` (30-day token), `server/src/routes/auth.ts:249-252` (logout only clears the cookie), `mobile/src/auth/AuthProvider.tsx:62-63` (the app calls logout, then deletes its copy).
- **What's wrong:** signing out in the app only forgets the token on that phone. The server keeps accepting the same token until it expires.
- **What an attacker could do:** anyone who copied the token gets up to 30 days of full access to that account: messages, photos, profile changes and account deletion. This is the case even after the person signs out, and there's no "sign out everywhere". The token could be copied from a rooted phone, a debug log or a shared test device.
- **Fix:**
  1. Add a `tokenVersion` (or `sessionsValidAfter` date) to the user.
  2. Put it in the login token and check it in `requireUser` and the socket middleware.
  3. Bump it on logout (for Bearer requests) and on "sign out of all devices".
  4. Optionally shorten app tokens and add a refresh step.

  This stays backward-compatible: tokens without the field can be treated as version 0.
- **Effort:** about 1–2 hours with tests.
- **Fixed by:** prompt 3 (sign-in checks), with the app side in prompt 10.

### F2: The chat deep link puts an unchecked id into the API path (4.3a)
- **Severity:** LOW
- **Where:** `mobile/src/app/chat/[id].tsx:26,40,55`, which builds `` `/matches/${id}/messages` `` from the link.
- **What's wrong:** a link such as `roundz://chat/..%2F..%2Fsomething` makes the app send an authenticated **GET** to a different API path ending in `/messages`. The phone's networking resolves the `../` segments.
- **What an attacker could do:** very little today. The response is never shown to the attacker, GETs don't change data (4.7), and the server still checks access. It is still an unvalidated value inside a signed-in request, and it would matter if a GET with side effects were ever added.
- **Fix:** do both of these:
  - Wrap the id with `encodeURIComponent(id)` in both calls.
  - Reject ids that don't look like the server's ids (for example `/^[A-Za-z0-9_-]{1,64}$/`), going back to Letters instead.

  Do the same for `/me/photos/${id}` and `/blocks/${id}`. Those ids come from the server, so they're safe today, but encoding them costs nothing.
- **Effort:** about 10 minutes.
- **Fixed by:** prompt 10 (Expo app).

### F3: Sign-in and upload limits are kept in memory (6.2)
- **Severity:** LOW
- **Where:** `server/src/routes/auth.ts:28-31`, `server/src/routes/photos.ts:16`. No `store:` is set, and no Redis store package is used anywhere in `server/src`.
- **What's wrong:** the counters live in one server process's memory.
- **What an attacker could do:**
  - Get a fresh allowance of failed sign-in attempts after every deploy or restart.
  - Get N times the allowance if the API ever runs as N copies.

  Google and Apple tokens can't be guessed, so the real risk is small. It does weaken flood protection on the app's sign-in and upload routes.
- **Fix:** use `rate-limit-redis` with the existing Redis connection for these limiters.
- **Effort:** about 30 minutes.
- **Fixed by:** prompt 6 (rate limiting).

---

## Overall rating: 🟡 acceptable

The app's own security basics are in good shape:
- The login token lives in the Keychain or Keystore and is kept out of backups.
- Photos only load through the server's access-checked links, using a separate one-day photo-only token.
- Exact location never leaves the server.
- Photos lose their EXIF on the phone and again on the server.
- No secrets are in the bundle or the git history.
- Android release builds block plain HTTP.
- Every chat, photo and member action the app calls is checked on the server against the signed-in person.

There are no critical or high findings. The main weakness is F1: an app login token that can't be revoked for 30 days. That is server-side, but it is the app's token. One iOS setting (plain-HTTP blocking) needs a build check and should be pinned in config. The sign-in and upload rate limits are kept in memory (F3, LOW). A handful of server-side items are only partly checked here because they belong to the server prompts.

## CRITICAL and HIGH findings
None.

## Quick wins (under 10 minutes each)
1. Encode and validate the chat id from deep links (F2): `mobile/src/app/chat/[id].tsx`. Prompt 10.
2. Pin iOS App Transport Security in `mobile/app.config.ts` (`ios.infoPlist.NSAppTransportSecurity: { NSAllowsArbitraryLoads: false }`) (9.2). Prompt 10.
3. Add `credentials.json`, `credentials/`, `google-services.json` and `GoogleService-Info.plist` to `mobile/.gitignore` (1.2). Prompt 2.
4. Ask for `Accuracy.Balanced` instead of `High` when saving location (`mobile/src/components/profile/LocationEditor.tsx:28`). The distance bands don't need more. Prompt 10.

## Full fix list (by severity, then effort)

| # | Severity | Item | Fix | Effort | Prompt |
|---|---|---|---|---|---|
| 1 | MEDIUM | F1 / 3.7 | Revocable app tokens (token version checked by `requireUser` + socket; bump on logout) | 1–2 h | 3 (+10) |
| 2 | LOW | F2 / 4.3a | Encode + validate the deep-link chat id | 10 min | 10 |
| 3 | LOW | F3 / 6.2 | Move sign-in and upload limiters to a Redis store | 30 min | 6 |
| 4 | needs check | 9.2 | Pin iOS ATS; confirm in an EAS build | 10 min | 10 |
| 5 | needs check | 1.2 | Ignore EAS `credentials.json` and Firebase config files | 5 min | 2 |
| 6 | needs check | 6.1 | Confirm or add limits for `chat:send`, reports, letters, votes, username check | 30–60 min | 6 |
| 7 | needs check | 4.1 | Read the Zod schemas for profile, bio, place, report, `round:intro`, `round:vote` | 30 min | 4 |
| 8 | needs check | 2.3 | Trace what `DELETE /api/me` removes | 30 min | 5 |
| 9 | needs check | 3.2 | Consider protected-by-default routing on the server | 1 h | 3 |
| 10 | needs check | 5.1 | Clear the 25 moderate tooling advisories when Expo/Jest update | 15 min | 9 |
| 11 | hardening | 9.4 | Fail a `production` EAS build if `EXPO_PUBLIC_DEMO=true` | 15 min | 10 |
| 12 | hardening | 4.8 | Custom error screen instead of Expo Router's default | 15 min | 10 |
| 13 | hardening | 4.5 | `Accuracy.Balanced` for location | 2 min | 10 |

## Already done right (don't break these)
- **Token storage:** in Keychain or Keystore, kept out of Android backups (`mobile/src/api/token.ts`). Sign-out clears the token, media token, socket, query cache and image memory (`mobile/src/auth/AuthProvider.tsx:61-71`).
- **Separate token types:** session, socket (2 min) and media (1 day). Each is accepted only where it belongs (`server/src/auth.ts:37-44`).
- **Photo access:** photos are never public. Every load is checked against owner, match, live round, admin and blocks, and the server answers 404, not 403 (`server/src/routes/photos.ts:105-111`).
- **Photo hygiene:** no EXIF from the picker, a JPEG re-save on the phone, and a WebP re-encode with metadata dropped on the server.
- **Location:** only a distance band ever reaches another member. Location is read once, with permission, and never in the background.
- **Sign-in tokens checked properly:** Google and Apple tokens are checked for audience, issuer and expiry, and Google also requires a verified email.
- **Email codes:** expire, are single-use, stored hashed, compared in constant time and rate-limited, and the option stays hidden behind `EXPO_PUBLIC_EMAIL_SIGNIN`.
- **Chat:** history and sending both check that you're in the match and not blocked.
- **No dangerous surfaces:** no WebView, no HTML rendering, no `console` logging, and no secrets in the bundle or history.
- **No needless permissions:** Android blocks storage and microphone permissions (`mobile/app.config.ts:41`), and the camera isn't requested.

## One-line verdicts
- 1.1 Hard-coded secrets: ✅ PASS
- 1.2 .gitignore and history: ⚠️ PARTIAL (EAS `credentials.json` / Firebase files not ignored)
- 1.3 Public-prefix variables: ✅ PASS
- 1.4 Logs and errors: ✅ PASS
- 1.5 Source maps: N/A (website)
- 1.6 Start-up setting checks: N/A (server start-up)
- 2.1 Raw SQL: N/A (no database in the app)
- 2.2 DATABASE_URL server-only: ✅ PASS
- 2.3 Account deletion: ⚠️ PARTIAL (server side not traced)
- 3.1 Member checks on the server: ✅ PASS
- 3.2 Protected by default: ⚠️ PARTIAL
- 3.3 Admin checks: N/A (no admin in the app)
- 3.4 Unapproved members kept out: ✅ PASS
- 3.5 Google/Apple verification: ✅ PASS
- 3.6 Login cookie: N/A (the app uses a Bearer token)
- 3.7 Token lifetimes and revocation: ❌ FAIL (MEDIUM, F1)
- 3.8 Email codes: ✅ PASS
- 4.1 Schema checks: ⚠️ PARTIAL
- 4.2 Acting user from the session: ✅ PASS
- 4.3 Other people's data: ✅ PASS; 4.3a deep-link id: ❌ FAIL (LOW, F2)
- 4.4 Blocks: ✅ PASS (pairing not traced)
- 4.5 Exact location: ✅ PASS
- 4.6 No HTML rendering: ✅ PASS
- 4.7 No data-changing GETs: ✅ PASS
- 4.8 Error leaks: ⚠️ PARTIAL
- 5.1 npm audit: ⚠️ PARTIAL (25 moderate, tooling only)
- 5.2 Suspicious packages: ✅ PASS
- 5.3 Lockfile: ✅ PASS
- 5.4 Outdated key packages: ✅ PASS
- 5.5 Unused packages: ✅ PASS
- 6.1 Which actions are limited: ⚠️ PARTIAL
- 6.2 Redis store and real IP: ❌ FAIL (LOW, F3)
- 7.1 CORS: N/A (not used by native apps)
- 7.2 Security headers: N/A (not used by native apps)
- 8.1 Type, size and count checks: ✅ PASS
- 8.2 EXIF removed: ✅ PASS
- 8.3 Names, privacy and content type: ✅ PASS (nosniff not checked)
- 8.4 Never served as HTML/SVG: ✅ PASS
- 9.1 Secure storage: ✅ PASS
- 9.2 No plain HTTP: ⚠️ PARTIAL (iOS ATS to pin and confirm)
- 9.3 Deep links: ✅ PASS
- 9.4 No secrets in the bundle: ✅ PASS

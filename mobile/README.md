# Roundz phone app (Expo)

The Roundz member app for iOS and Android, built with React Native and Expo. It talks to the same server as the website (`../server`, live at https://roundz-api.onrender.com) and uses the server's API unchanged. The website and the Capacitor app in `../client` are untouched and keep working.

- Stack: Expo SDK 58, Expo Router, strict TypeScript, TanStack Query, Socket.IO, Reanimated, expo-image.
- App ID: `app.roundz.mobile` (iOS bundle identifier and Android package).
- Feature list and the test that proves each item: [`PARITY.md`](PARITY.md).

## 1. Setup

```bash
cd mobile
npm install
cp .env.example .env    # then fill in the values below
```

| Variable | What it is |
|---|---|
| `EXPO_PUBLIC_API_URL` | The API server. Default `https://roundz-api.onrender.com`. For a local server on an Android emulator use `http://10.0.2.2:4000`. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | The **Web** OAuth client ID, the same one the website uses (`GOOGLE_CLIENT_ID` on the server). Google puts it in the ID token's audience. |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | The **iOS** OAuth client ID. The build also derives the iOS URL scheme from it. |
| `EXPO_PUBLIC_EMAIL_SIGNIN` | `true` shows email-code sign-in. Leave it `false` until the server can send email. |
| `EAS_PROJECT_ID` | Set automatically by `eas init`. Optional for local builds. |

`EXPO_PUBLIC_*` values are baked into the app when it's built. Change them, then rebuild. Never commit `.env`. It and keystores are git-ignored.

## 2. Run it with a development build

Google sign-in uses native code, so Expo Go can't run this app. Use a development build instead. You build it once and reinstall it only when native packages change.

```bash
# Android: an emulator, or a phone with USB debugging
npx expo run:android

# iOS (macOS with Xcode)
npx expo run:ios

# Or build it in the cloud and install it on a phone
npx eas build -p android --profile development
```

After that, start the JS server and open the installed app:

```bash
npx expo start          # same as: npm start
```

Checks:

```bash
npx jest                # tests (jest-expo + React Native Testing Library)
npx tsc --noEmit        # type check
```

## 3. Build an APK to share (EAS)

```bash
npm install -g eas-cli
eas login
eas init                # once: links the project and sets the project ID
eas build -p android --profile preview
```

The `preview` profile builds an installable `.apk` for internal sharing. EAS prints a download link and a QR code. `production` builds a Play Store bundle (`.aab`) and bumps the version code on its own. Set the `EXPO_PUBLIC_*` values for cloud builds too, with `eas env:create` or in the `env` section of a profile. EAS doesn't read your local `.env`.

The profiles in `eas.json`:

| Profile | Output | For |
|---|---|---|
| `development` | APK with the dev client | daily work with `npx expo start` |
| `preview` | APK | testers |
| `production` | AAB / App Store build | the stores |

## 4. Google sign-in setup (Google Cloud Console)

All three clients must be in the **same Google Cloud project** as the website's Web client.

1. **Web client**: you already have it (the website's). Put its ID in `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. The app asks Google for an ID token for this client, so the server's existing `GOOGLE_CLIENT_ID` already accepts it.
2. **Android client**: APIs & Services → Credentials → Create OAuth client ID → *Android*.
   - Package name: `app.roundz.mobile`.
   - SHA-1: make **one Android client per signing key**. A wrong SHA-1 shows as `DEVELOPER_ERROR [10]` on the sign-in screen.
     - EAS builds: `eas credentials -p android` → pick the profile → copy *SHA1 Fingerprint*.
     - Local `npx expo run:android` debug builds: `keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android`.
     - Play Store: Play Console → *Test and release* → *App integrity* → *App signing key certificate* → SHA-1. Google re-signs store builds with this key.
3. **iOS client**: Create OAuth client ID → *iOS*, bundle ID `app.roundz.mobile`. Put its ID in `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and rebuild. The config plugin adds the reversed client ID as a URL scheme.
4. **Server (Render)**: in the API service's *Environment*, add the Android and iOS client IDs to `GOOGLE_CLIENT_IDS`, comma-separated. Keep `GOOGLE_CLIENT_ID` as the web client. The server accepts any of these as the token's audience (`server/src/routes/auth.ts`). Save, and Render redeploys.

**Sign in with Apple (iOS):** turn on the *Sign in with Apple* capability for `app.roundz.mobile` in your Apple Developer account. EAS does this when it manages your credentials. Then add `app.roundz.mobile` to the server's `APPLE_CLIENT_IDS` (comma-separated) on Render.

## 5. How it fits together

```
src/
  app/            screens (Expo Router): join, (tabs)/tonight|letters|you, chat/[id], privacy, terms
  api/            every API type, the HTTP client (Bearer token), photo links with the media token
  auth/           Google / Apple sign-in, the signed-in member, sign-out
  live/           the Socket.IO connection and the live room state
  room/           Tonight's stages: writing, the opened letter, voting, the match
  components/     stationery UI, photo manager, safety sheet, profile editors
  theme/          the weekly theme from /sessions/next ("Letters" by default)
  lib/            server clock, dates and ages, image shrinking, haptics, motion
  content/        Privacy and Terms text (same as client/src/pages/Legal.tsx)
test/             jest-expo + React Native Testing Library
```

- **The login token** comes from `POST /api/auth/google|apple` with `app: true`, the same requests as the Capacitor app. It's kept in the iOS Keychain or Android Keystore (expo-secure-store) and sent as `Authorization: Bearer`.
- **Tonight** renders only from the server's `state` snapshot. Reopening the app, or reconnecting after the background, puts you back on the same screen and timer. The socket reconnects as soon as the app returns to the foreground, and the server keeps the seat for 20 s.
- **Time**: every countdown uses the server's clock, learned from `serverNow`, so a phone set to the wrong time still shows the right countdown.
- **Photos** load only through the server's access-checked `/api/photos/:id?mt=<media token>` links. The token is photo-only and short-lived. Photos are cached in memory only, never on disk or anywhere shared, and are cleared on sign-out.
- **Location** is optional. It's read once, with permission, and sent to `PUT /api/me/location`. It's never shown to anyone, and partners see only a distance band.
- No analytics or tracking SDKs.

## 6. Demo mode

To click through every screen without a server or a Google login, start with `EXPO_PUBLIC_DEMO=true` (for example `EXPO_PUBLIC_DEMO=true npx expo start`). A pretend server inside the app (`src/demo/`) answers every request with made-up people (faces from pravatar.cc). A red **Demo** button at the top right jumps to any screen: each joining step, each moment of a session, a match, no match, Letters and You. Nothing is sent to the Roundz server. Never set it in a real build.

## 7. Not matched exactly

Things that differ from the website, on purpose or by necessity:

- **Theme fonts**: colours, corner radius and tagline follow the weekly theme. Fonts are always the four bundled families (Newsreader, Instrument Sans, IBM Plex Mono, Caveat). A theme that names a different web font falls back to these, because phone apps can't load arbitrary web fonts at runtime.
- **No Home tab**: the website's home page (countdown, how it works) is folded into Tonight, which shows the countdown before a session. The app has three tabs: Tonight, Letters, You.
- **Decoration is 2.5D, not WebGL**: the website draws its table, seal and hearts with three.js. The app redraws them with SVG and Reanimated (`src/art/`): the turning table of envelope seats with portrait stamps, red threads between people writing to each other, the floating wax seal with its heartbeat, the heart burst and heart rain on a match, and the spinning heart when Letters is empty. The look and timings follow the website, but depth is faked with scale and stacking instead of a real 3D camera. With Reduce Motion it all stands still.
- **Date of birth** is three number boxes (DD / MM / YYYY) instead of the browser's date picker. The rules and wording are the same as the server's.
- **Wording**: "Keep this page open" became "Keep this screen open" (and similar for "page" → "screen").
- **Voting with the keyboard** (arrow keys) doesn't exist on phones. You drag the card or tap the buttons.
- **Opening a chat after a match** replaces the Tonight screen in the app's navigation, instead of opening a new browser tab.
- **"Replace photo"**: the server holds at most three photos, so the app picks the new photo first, then deletes the old one, uploads the new one and moves it into the old one's place (three calls instead of one).
- **Admin** is not in the app. Use the website.

Not covered by automated tests, so check these on a device: dragging the vote card, Reduce Motion, message grouping in chat, and that approved members land on Tonight. The app has not been run on a phone yet.

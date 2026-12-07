# Roundz on Android and iPhone

The apps are the same React app as the website, wrapped with Capacitor (`client/android`, `client/ios`).
Every screen, feature and UI change lives once in `client/src` and shows up on the web and in both apps.

## What's different inside the apps

| | Website | Apps |
|---|---|---|
| Sign-in | Google web button, login cookie | Phone's own Google sign-in (plus Apple on iPhone), login token kept on the device |
| API calls | `/api` on the site (Vercel forwards) | Straight to `https://roundz-api.onrender.com` (`VITE_API_URL` to change) |
| Photos | Cookie | Photo links carry a photo-only token that expires in a day |
| Location | Browser prompt | Phone's location permission |

Store requirements already built in: delete account (Profile → Delete my account), report and block,
admin review of reports, Privacy (`/privacy`) and Terms (`/terms`) pages, 18+ confirmation,
and Sign in with Apple next to Google on iPhone.

## Everyday commands (from `client/`)

```
npm test                 # app and screen tests
npm run app:sync         # build the site and copy it into both apps
npm run app:android      # open the Android project in Android Studio
npm run app:ios          # open the iOS project in Xcode (Mac only)
```

Backend tests (from `server/`, Docker running): `npm test`. They use a separate `roundz_test` database and Redis db 15.

## One-time setup before the first release

### 1. Pick the app ID
`client/capacitor.config.ts` → `appId: "app.roundz.mobile"`. Change it now if you want another (it can never change after the first upload), then run `npx cap sync`.

### 2. Google sign-in for the apps (Google Cloud → APIs & Services → Credentials)
- **Android client:** Create OAuth client ID → Android. Package name = the app ID. SHA-1 = from your upload key (`keytool -list -v -keystore <your.keystore>`) **and** from Play Console → App integrity → App signing key.
- **iOS client:** Create OAuth client ID → iOS. Bundle ID = the app ID. Put its client ID in `VITE_GOOGLE_IOS_CLIENT_ID` and its "reversed client ID" as a URL scheme in Xcode (Info → URL Types).
- **Render** (roundz-api → Environment): `GOOGLE_CLIENT_IDS` = the Android and iOS client IDs, comma-separated.

### 3. Sign in with Apple (Apple Developer account)
- Enable "Sign in with Apple" for the app ID, and add the capability in Xcode (Signing & Capabilities).
- **Render:** `APPLE_CLIENT_IDS` = the app ID.
- Build env: `VITE_APPLE_CLIENT_ID` = the app ID.

### 4. Accounts and costs
- Google Play Console: one-time $25. Android builds work on Windows (Android Studio).
- Apple Developer Program: $99/year. iOS builds need a Mac with Xcode, or a cloud Mac service (Codemagic, Ionic Appflow, GitHub Actions macOS runners).

## Store listing checklist
- Privacy policy URL: `https://roundz-murex.vercel.app/privacy` (or your domain). **Review the draft text and fill in the contact email first.**
- Account deletion URL (Play asks): the same site, Profile → Delete my account.
- Content rating / age rating: 18+, dating.
- Data safety (Play) / App Privacy (Apple): email, name, photos, precise location (optional, used for matching, not shared), messages, user-generated content; no ads, no tracking, not sold.
- Review notes: give reviewers a test account (approved, 3 photos) and a scheduled session time, since rooms only open during sessions.

## Weekly UI changes
UI changes ship to the website as soon as they're pushed. The apps carry a copy of the site, so they get
changes when you publish a new app version (`npm run app:sync`, bump the version, upload).
To push UI changes to installed apps without a store release, add a live-update service
(for example Capgo or Ionic Appflow) later. Store rules allow this for web code, not for new native features.

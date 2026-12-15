import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Roundz for iOS and Android.
 *
 * The app ID stays `app.roundz.mobile` on both platforms, so this app replaces the Capacitor app
 * in the stores (same listing, same Google OAuth clients, same Apple "Sign in with Apple" setup).
 * Settings come from EXPO_PUBLIC_* variables; see .env.example. Never commit real keys.
 */
const APP_ID = "app.roundz.mobile";
const PAPER = "#ebe4d6";
const CARD = "#fbf8f1";

/** Google's iOS sign-in returns to the app through the reversed iOS client ID. */
function googleIosUrlScheme(): string {
  const id = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  if (!id) return "com.googleusercontent.apps.set-EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID";
  return `com.googleusercontent.apps.${id.replace(/\.apps\.googleusercontent\.com$/, "")}`;
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Roundz",
  slug: "roundz",
  scheme: "roundz",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/roundz-icon.png",
  userInterfaceStyle: "light",
  backgroundColor: PAPER,
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: false,
    usesAppleSignIn: true,
    config: { usesNonExemptEncryption: false },
  },
  android: {
    package: APP_ID,
    adaptiveIcon: { foregroundImage: "./assets/roundz-icon.png", backgroundColor: CARD },
    // Photos are picked with the system photo picker, so no storage permission is needed.
    blockedPermissions: ["android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE", "android.permission.RECORD_AUDIO"],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    "expo-router",
    "expo-dev-client",
    "expo-secure-store",
    "expo-font",
    "expo-image",
    "expo-apple-authentication",
    ["expo-splash-screen", { image: "./assets/roundz-icon.png", imageWidth: 160, resizeMode: "contain", backgroundColor: PAPER }],
    ["@react-native-google-signin/google-signin", { iosUrlScheme: googleIosUrlScheme() }],
    [
      "expo-image-picker",
      { photosPermission: "Roundz uses your photos so you can add three to your profile.", cameraPermission: false, microphonePermission: false },
    ],
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "Roundz uses your location once, when you ask, to pair you with people nearby. Nobody sees where you are.",
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
      },
    ],
  ],
  experiments: { typedRoutes: true },
  extra: { eas: { projectId: process.env.EAS_PROJECT_ID } },
});

import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android and iOS apps wrap the same React app as the website (built into dist/).
 * appId is the app's permanent store identity: choose it before the first upload, it can't change afterwards.
 */
const config: CapacitorConfig = {
  appId: "app.roundz.mobile",
  appName: "Roundz",
  webDir: "dist",
  android: {
    // The app loads from https://localhost, so photo and API calls go out over HTTPS only.
    allowMixedContent: false,
  },
  ios: {
    contentInset: "never",
  },
  plugins: {
    SplashScreen: { launchShowDuration: 800, backgroundColor: "#0e0814", showSpinner: false },
    StatusBar: { overlaysWebView: false, style: "DARK", backgroundColor: "#0e0814" },
  },
};

export default config;

/**
 * Build-time settings. Expo inlines EXPO_PUBLIC_* values when the app is bundled,
 * so each one must be read with its full, literal name.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || "https://roundz-api.onrender.com").replace(/\/+$/, "");

export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || undefined;
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || undefined;

/**
 * Email sign-in is hidden until the server can send email.
 * Turn it on with EXPO_PUBLIC_EMAIL_SIGNIN=true and a new build.
 */
export function emailSignInEnabled(value: string | undefined = process.env.EXPO_PUBLIC_EMAIL_SIGNIN): boolean {
  return value === "true";
}

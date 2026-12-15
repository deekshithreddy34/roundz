/* Test setup: native modules the app uses, replaced with small in-memory fakes. */
import { setUpTests } from "react-native-reanimated";

setUpTests();

// Gesture Handler binds itself to Reanimated's UI runtime on a microtask; there is no UI runtime in Jest.
jest.mock("react-native-worklets", () => ({ ...jest.requireActual("react-native-worklets"), getUIRuntimeHolder: () => ({}) }));

jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

// The login token lives in the keychain on a phone; in tests, in a Map.
jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
    __store: store,
  };
});

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(async () => {}),
  selectionAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
}));

jest.mock("expo-image", () => {
  const { View } = require("react-native");
  const Image = (props: Record<string, unknown>) => require("react").createElement(View, { ...props, testID: props.testID ?? "image", accessibilityLabel: props.accessibilityLabel });
  Image.clearMemoryCache = jest.fn(async () => true);
  return { Image };
});

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
  Redirect: () => null,
}));

jest.mock("@react-native-google-signin/google-signin", () => ({
  GoogleSignin: { configure: jest.fn(), hasPlayServices: jest.fn(async () => true), signIn: jest.fn(), signOut: jest.fn(async () => {}) },
  statusCodes: { SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED", IN_PROGRESS: "IN_PROGRESS", PLAY_SERVICES_NOT_AVAILABLE: "PLAY_SERVICES_NOT_AVAILABLE", SIGN_IN_REQUIRED: "SIGN_IN_REQUIRED" },
  isSuccessResponse: (r: { type: string }) => r?.type === "success",
  isErrorWithCode: (e: unknown) => typeof e === "object" && e !== null && "code" in e,
}));

jest.mock("expo-apple-authentication", () => ({
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));

jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));

jest.mock("expo-image-manipulator", () => {
  const saveAsync = jest.fn(async () => ({ uri: "file:///shrunk.jpg", width: 1600, height: 1200 }));
  const ctx = { resize: jest.fn(), renderAsync: jest.fn(async () => ({ saveAsync })) };
  ctx.resize.mockReturnValue(ctx);
  return { ImageManipulator: { manipulate: jest.fn(() => ctx) }, SaveFormat: { JPEG: "jpeg" }, __ctx: ctx, __saveAsync: saveAsync };
});

jest.mock("expo-location", () => ({
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: "granted" })),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 17.4, longitude: 78.5 } })),
  Accuracy: { High: 4 },
}));

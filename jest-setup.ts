import { afterEach, jest } from "@jest/globals";
import * as mockAsyncStorage from "@react-native-async-storage/async-storage/jest/async-storage-mock";
import type { ReactNode } from "react";
import { Platform } from "react-native";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Worklets has no native module under Jest, and Reanimated 4.7 throws on
// import under the native preset (even through its own mock), so stand in
// for the parts the app uses. Animations finish immediately. Tests that need
// more still override this with their own jest.mock.
jest.mock("react-native-worklets", () =>
  require("react-native-worklets/src/mock"),
);
jest.mock("react-native-reanimated", () => {
  const { Image, ScrollView, Text, View } = require("react-native");
  return {
    __esModule: true,
    // Gesture Handler checks for createAnimatedComponent when it loads
    default: {
      Image,
      ScrollView,
      Text,
      View,
      createAnimatedComponent: (component: unknown) => component,
    },
    // Gesture Handler's gesture hooks check config values with isSharedValue
    isSharedValue: () => false,
    // Shared values keep their identity across renders, like the real ones
    useSharedValue: (initial: unknown) =>
      require("react").useRef({ value: initial }).current,
    useAnimatedStyle: (factory: () => object) => factory(),
    useAnimatedRef: () => require("react").useRef(null),
    useAnimatedScrollHandler: () => () => {},
    scrollTo: () => {},
    Extrapolation: { CLAMP: "clamp", EXTEND: "extend", IDENTITY: "identity" },
    // Piecewise linear like the real one: each value maps within the
    // segment of adjacent input points it falls in. Outside the range it
    // extends the outer segment unless clamped ("clamp" or per side).
    interpolate: (
      value: number,
      input: number[],
      output: number[],
      extrapolation?:
        string | { extrapolateLeft?: string; extrapolateRight?: string },
    ) => {
      const left =
        typeof extrapolation === "object"
          ? extrapolation.extrapolateLeft
          : extrapolation;
      const right =
        typeof extrapolation === "object"
          ? extrapolation.extrapolateRight
          : extrapolation;
      const last = input.length - 1;
      if (value <= input[0] && left === "clamp") return output[0];
      if (value >= input[last] && right === "clamp") return output[last];
      let i = 0;
      while (i < last - 1 && value > input[i + 1]) i++;
      const [inStart, inEnd] = [input[i], input[i + 1]];
      const progress =
        inEnd === inStart ? 0 : (value - inStart) / (inEnd - inStart);
      return output[i] + progress * (output[i + 1] - output[i]);
    },
    // Layout animations do nothing in the mock
    FadeInDown: {},
    FadeOutDown: {},
    withTiming: (
      toValue: unknown,
      _config?: unknown,
      callback?: (finished: boolean) => void,
    ) => {
      callback?.(true);
      return toValue;
    },
  };
});
// Gesture Handler's own Jest mocks; with Worklets mocked it otherwise calls
// native methods that jest-expo's generic module mock lacks
require("react-native-gesture-handler/jestSetup");

jest.mock("@react-native-vector-icons/lucide/static", () => ({
  default: jest.fn(),
  __esModule: true,
}));

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: {
        enableActions: true,
        enableAnalytics: true,
        enableEngagement: true,
        wpUrl: "https://www.volksverpetzer.de",
        feeds: {
          wp: [
            {
              handle: "https://www.volksverpetzer.de",
              label: "Artikel",
              enabled: true,
            },
            {
              handle: "https://www.pruefpunkt.org",
              label: "Prüfpunkt Artikel",
              sourceName: "Prüfpunkt",
              enabled: true,
            },
          ],
          insta: [
            {
              handle: "volksverpetzer",
              label: "Instagram",
              enabled: true,
            },
            {
              handle: "pruefpunkt",
              label: "Prüfpunkt Instagram",
              enabled: true,
            },
          ],
          yt: { enabled: true },
          bsky: { handle: "volksverpetzer.de", enabled: true },
        },
        colorScheme: {
          light: {
            text: "#111",
            background: "#fff",
            surface: "#E2F0F5",
            surfaceInput: "#BADDE8",
            surfaceDisabled: "#bbb",
            surfaceAccent: "#F5E2EC",
            textMuted: "#aaa",
            iconSubtle: "#8B8B8B",
            onPrimary: "#3893C0",
            accent: "#DB2685",
            primary: "#1b7194",
            primaryMuted: "#3893C0",
            linkText: "#1B7194",
            pruefpunkt: "#442674",
            error: "#C62828",
            warning: "#9A5B00",
            success: "#2B7330",
          },
          dark: {
            text: "#111",
            background: "#fff",
            surface: "#E2F0F5",
            surfaceInput: "#BADDE8",
            surfaceDisabled: "#bbb",
            surfaceAccent: "#281422",
            textMuted: "#aaa",
            iconSubtle: "#8B8B8B",
            onPrimary: "#3893C0",
            accent: "#DB2685",
            primary: "#1b7194",
            primaryMuted: "#3893C0",
            linkText: "#4A9CC7",
            pruefpunkt: "#8B5CF6",
            error: "#EF5350",
            warning: "#E0A84A",
            success: "#66BB6A",
          },
        },
      },
    },
  },
}));

jest.mock("expo-router", () => {
  const Tabs = ({ children }: { children: ReactNode }) => children;
  Tabs.Screen = jest.fn(() => null);

  return {
    __esModule: true,
    Tabs,
    useFocusEffect: jest.fn(),
  };
});

jest.mock("@react-native-async-storage/async-storage", () => mockAsyncStorage);

jest.mock("react-native-safe-area-context", () => {
  // The bundled mock only exposes a default export; surface its members as
  // named exports too so `import { useSafeAreaInsets }` resolves.
  const mock = require("react-native-safe-area-context/jest/mock").default;
  return { __esModule: true, default: mock, ...mock };
});

jest.mock("expo-notifications", () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
  AndroidImportance: {
    HIGH: 4,
    DEFAULT: 3,
  },
}));

jest.mock("expo-device", () => ({
  isDevice: true,
}));

jest.mock("expo-web-browser", () => ({
  __esModule: true,
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: "opened" })),
}));

jest.mock("#/hooks/useAppColorScheme", () => ({
  useAppColorScheme: jest.fn(() => "light"),
  useCorporateColor: jest.fn(() => "#1b7194"),
  useLinkColor: jest.fn(() => "#1B7194"),
  ColorScheme: { light: "light", dark: "dark" },
}));

jest.mock("expo-application", () => ({
  nativeBuildVersion: "1.0.0",
}));

// expo-video is native; tests read the shared player through
// require("expo-video").mockPlayer.
jest.mock("expo-video", () => {
  const React = require("react");
  const { View } = require("react-native");
  const mockPlayer = { play: jest.fn(), pause: jest.fn() };
  return {
    __esModule: true,
    mockPlayer,
    useVideoPlayer: jest.fn(
      (_source: unknown, setup?: (player: typeof mockPlayer) => void) => {
        setup?.(mockPlayer);
        return mockPlayer;
      },
    ),
    VideoView: (props: object) =>
      React.createElement(View, { testID: "reel-video-view", ...props }),
  };
});

jest.mock("expo/fetch", () => ({
  fetch: (...args: unknown[]) => (globalThis as any).fetch(...args),
}));

const originalPlatform = Platform.OS;

afterEach(() => {
  Object.defineProperty(Platform, "OS", {
    value: originalPlatform,
    configurable: true,
  });
});

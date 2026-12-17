import type { ConfigContext, ExpoConfig } from "@expo/config";
import { loadModuleSync } from "@expo/require-utils";
import path from "node:path";

import type vvpConfig from "./config/volksverpetzer.config";
import * as pkg from "./package.json";

// Expo's config loader only transpiles this entry file; a plain `import` of a
// sibling `./config/*.ts` would fall through to Node's require, which can't load
// TypeScript. We load each variant through Expo's own per-file loader instead —
// it transpiles via tsc / Node's native type-stripping (never esbuild, which the
// F-Droid source scanner strips), and registers no global require hook. The
// `import type` above is erased at runtime and only supplies the shared shape.
type VariantConfig = typeof vvpConfig;

const loadVariant = (name: "volksverpetzer" | "mimikama"): VariantConfig =>
  loadModuleSync(path.join(__dirname, "config", `${name}.config.ts`)).default;

// Fallback auf "volksverpetzer", wenn process.env.APP nicht gesetzt ist
const appEnv = (process.env.APP ?? "volksverpetzer").toLowerCase();

const variableConfig = loadVariant(
  appEnv === "volksverpetzer" ? "volksverpetzer" : "mimikama",
);
const buildFossOnly = process.env.BUILD_FOSS_ONLY === "true";

// Optional build label shown on the settings screen to mark non-production
// store builds (e.g. "beta"). Set per profile via eas.json `env.BUILD_LABEL`
// (the same mechanism as `APP`, and the only env that reaches EAS cloud build
// workers). Production profiles set nothing, so production builds show no label.
const buildLabel = process.env.BUILD_LABEL;

const config = ({ config }: ConfigContext): ExpoConfig => {
  return {
    ...config,
    name: variableConfig.appName,
    slug: variableConfig.slug,
    version: pkg.version,
    platforms: ["ios", "android", "web"],
    experiments: {
      typedRoutes: true,
    },
    orientation: "portrait",
    icon: variableConfig.assets.icon,
    scheme: "vvpapp",
    userInterfaceStyle: "automatic",
    plugins: [
      "./plugins/gradleproperties.plugin.ts",
      "./plugins/withNativeLibConstraints.plugin.ts",
      "@react-native-vector-icons/lucide",
      ["expo-router"],
      ["expo-asset"],
      "./plugins/withOptionalScreenFeatures.plugin.ts",
      [
        "expo-audio",
        // `enableBackgroundPlayback` already defaults to true in expo-audio
        // (adds the Android media foreground service + `UIBackgroundModes:
        // audio` on iOS). Kept explicit as a guard against that default
        // changing in a future SDK bump — actual background playback is
        // still gated at runtime by AudioPlayer's setAudioModeAsync calls,
        // not by this flag alone.
        { microphonePermission: false, enableBackgroundPlayback: true },
      ],
      [
        "expo-sharing",
        {
          ios: {
            enabled: true,
            activationRule: {
              supportsText: true,
              supportsWebUrlWithMaxCount: 1,
              supportsWebPageWithMaxCount: 0,
            },
          },
          android: {
            enabled: true,
            singleShareMimeTypes: ["text/*"],
          },
        },
      ],
      ...(!buildFossOnly
        ? [
            [
              "@stripe/stripe-react-native",
              {
                merchantIdentifier:
                  variableConfig.extraConfig.donations.merchantIdentifier,
                enableGooglePay: false,
                // Resolve the Stripe iOS SDK through CocoaPods: its Swift
                // Package Manager path needs dynamic frameworks, but Expo's
                // precompiled modules force React-Core dependents (Stripe
                // included) to static linkage
                disableSPM: true,
              },
            ] as [string, any],
            [
              "expo-notifications",
              {
                icon: variableConfig.assets.notificationIcon,
                color: variableConfig.extraConfig.themeColor,
              },
            ] as [string, any],
          ]
        : ["./plugins/withSplitAbi.plugin.ts" as const]),
      [
        "expo-custom-assets",
        {
          assetsPaths: ["./assets/rive"],
        },
      ],
      [
        "expo-splash-screen",
        {
          image: variableConfig.assets.splash,
          backgroundColor:
            variableConfig.extraConfig.splashBackgroundColor ??
            variableConfig.extraConfig.themeColor,
          imageWidth: variableConfig.extraConfig.splashImageWidth,
          // Android 12+: use the system splash exit animation instead of
          // expo-splash-screen's custom fade (SDK 59)
          android: { exitAnimation: "system" },
        },
      ],
      // Dev builds only: skip the dev menu's first-launch intro, which blocks
      // the app on every fresh simulator/device install.
      ["expo-dev-client", { skipOnboarding: true }],
      [
        "expo-build-properties",
        {
          ios: {
            // SDK 59 beta: with precompiled Expo modules, `pod install` fails
            // with "Unable to find a specification named `expo-dev-menu/Main`".
            // Build them from source until that is fixed upstream, then drop
            // this (precompiled modules make iOS builds much faster).
            usePrecompiledModules: false,
          },
        },
      ],
      "expo-font",
      "expo-image",
      "expo-mail-composer",
      "expo-status-bar",
      "expo-web-browser",
    ],
    updates: {
      // Disable EAS updates for production builds
      enabled: false,
      fallbackToCacheTimeout: 0,
      url: "https://u.expo.dev/" + variableConfig.extraConfig.eas.projectId,
    },
    ios: {
      associatedDomains: variableConfig.iOSAssociatedDomains,
      infoPlist: {
        CFBundleLocalizations: ["de"],
        UIBackgroundModes: ["audio"],
        NSPhotoLibraryAddUsageDescription:
          "Damit du Bilder aus der App lokal speichern kannst.",
        NSCameraUsageDescription:
          "Wir benötigen die Kamera, um Bilder hochladen zu können.",
        LSApplicationQueriesSchemes: ["vvp"],
        RCTAsyncStorageExcludeFromBackup: false,
      },
      bundleIdentifier: variableConfig.packageName,
      supportsTablet: true,
      config: {
        usesNonExemptEncryption: false,
      },
    },
    android: {
      package: variableConfig.packageName,
      googleServicesFile: buildFossOnly
        ? undefined
        : variableConfig.googleServicesFile,
      allowBackup: true,
      intentFilters: [
        {
          action: "VIEW",
          autoVerify: true,
          data: variableConfig.AndroidIntentFilters,
          category: ["BROWSABLE", "DEFAULT"],
        },
      ],
      blockedPermissions: [
        "android.permission.RECORD_AUDIO",
        "android.permission.CAMERA",
        "android.permission.ACTIVITY_RECOGNITION",
      ],
      permissions: ["WAKE_LOCK"],
      adaptiveIcon: {
        foregroundImage: variableConfig.assets.icon,
        monochromeImage: variableConfig.assets.iconMono,
        backgroundColor: "#ffffff",
      },
    },
    extra: {
      ...variableConfig.extraConfig,
      isFoss: buildFossOnly,
      ...(buildLabel && { buildLabel }),
      ...(buildFossOnly && { enableAnalytics: false }),
    },
    ...(buildFossOnly && {
      autolinking: {
        android: {
          exclude: [
            "expo-notifications",
            "@stripe/stripe-react-native",
            "expo-store-review",
          ],
        },
      },
    }),
    runtimeVersion: {
      policy: "sdkVersion",
    },
  };
};

export default config;

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

type PluginEntry = string | [string, Record<string, unknown>];
type LoadedConfig = {
  extra: Record<string, unknown>;
  plugins: PluginEntry[];
};
type ConfigFn = (ctx: { config: object }) => LoadedConfig;

describe("app.config extra", () => {
  beforeEach(() => {
    jest.resetModules();
    process.env.APP = "volksverpetzer";
  });

  afterEach(() => {
    delete process.env.BUILD_FOSS_ONLY;
    delete process.env.APP;
  });

  function loadConfig(): LoadedConfig {
    const { default: fn } = require("../app.config") as { default: ConfigFn };
    return fn({ config: {} });
  }

  describe("FOSS build (BUILD_FOSS_ONLY=true)", () => {
    beforeEach(() => {
      process.env.BUILD_FOSS_ONLY = "true";
    });

    it("disables analytics", () => {
      expect(loadConfig().extra.enableAnalytics).toBe(false);
    });

    it("marks build as FOSS", () => {
      expect(loadConfig().extra.isFoss).toBe(true);
    });
  });

  describe("non-FOSS build (BUILD_FOSS_ONLY unset)", () => {
    it("preserves enableAnalytics from variant config", () => {
      expect(loadConfig().extra.enableAnalytics).toBe(true);
    });

    it("marks build as non-FOSS", () => {
      expect(loadConfig().extra.isFoss).toBe(false);
    });
  });

  describe("splash screen and notification plugins", () => {
    function pluginOptions(name: string): Record<string, unknown> {
      const entry = loadConfig().plugins.find(
        (plugin) => Array.isArray(plugin) && plugin[0] === name,
      );
      return (entry as [string, Record<string, unknown>])[1];
    }

    it("uses the Mimikama splash background and image width", () => {
      process.env.APP = "mimikama";
      expect(pluginOptions("expo-splash-screen")).toMatchObject({
        backgroundColor: "#FBF9F5",
        imageWidth: 200,
      });
    });

    it("uses the new Mimikama brand color for notifications", () => {
      process.env.APP = "mimikama";
      expect(pluginOptions("expo-notifications").color).toBe("#A64235");
    });

    it("falls back to themeColor and the default width without overrides", () => {
      const splash = pluginOptions("expo-splash-screen");
      const { themeColor } = loadConfig().extra;
      expect(themeColor).toBe("#1b7194");
      expect(splash.backgroundColor).toBe(themeColor);
      expect(splash.imageWidth).toBeUndefined();
    });
  });
});

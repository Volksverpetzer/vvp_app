import { describe, expect, it } from "@jest/globals";

import { toWebUrl, upgradeToHttps } from "#/helpers/utils/httpsUrl";

describe("toWebUrl", () => {
  it("returns http and https URLs as they are", () => {
    expect(toWebUrl("https://example.com/a?b=1#c")).toBe(
      "https://example.com/a?b=1#c",
    );
    expect(toWebUrl("http://example.com")).toBe("http://example.com");
  });

  it("lowercases only the scheme", () => {
    expect(toWebUrl("HTTPS://Example.com/A")).toBe("https://Example.com/A");
  });

  it("rejects URLs without a host", () => {
    expect(toWebUrl("https://")).toBeUndefined();
    expect(toWebUrl("https://?q")).toBeUndefined();
    expect(toWebUrl("https:///path")).toBeUndefined();
    expect(toWebUrl("https://#top")).toBeUndefined();
  });

  it("rejects other schemes and non-strings", () => {
    expect(toWebUrl("mailto:someone@example.com")).toBeUndefined();
    expect(toWebUrl("example.com")).toBeUndefined();
    expect(toWebUrl(null)).toBeUndefined();
  });
});

describe("upgradeToHttps", () => {
  it("upgrades http to https and keeps the rest", () => {
    expect(upgradeToHttps("http://example.com/A")).toBe(
      "https://example.com/A",
    );
    expect(upgradeToHttps("HTTP://example.com")).toBe("https://example.com");
    expect(upgradeToHttps("https://example.com")).toBe("https://example.com");
  });

  it("rejects URLs without a host", () => {
    expect(upgradeToHttps("http:///path")).toBeUndefined();
    expect(upgradeToHttps("https://?q")).toBeUndefined();
  });
});

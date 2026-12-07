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

  it("accepts userinfo, ports and IPv6 hosts", () => {
    expect(toWebUrl("https://user:pw@example.com:8443/a")).toBe(
      "https://user:pw@example.com:8443/a",
    );
    expect(toWebUrl("http://[2001:db8::1]:8080/")).toBe(
      "http://[2001:db8::1]:8080/",
    );
    expect(toWebUrl("https://example.com:65535")).toBe(
      "https://example.com:65535",
    );
  });

  it("rejects malformed authorities", () => {
    expect(toWebUrl("https://:443")).toBeUndefined();
    expect(toWebUrl("https://user@")).toBeUndefined();
    expect(toWebUrl("https://user@/path")).toBeUndefined();
    expect(toWebUrl("https://foo:bad")).toBeUndefined();
    expect(toWebUrl("https://foo:")).toBeUndefined();
    expect(toWebUrl("https://foo:65536")).toBeUndefined();
    expect(toWebUrl("https://[2001:db8::1")).toBeUndefined();
    expect(toWebUrl("https://bad host.com")).toBeUndefined();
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

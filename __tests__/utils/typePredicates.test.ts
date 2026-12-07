import { describe, expect, it } from "@jest/globals";

import {
  hasCreatedAt,
  hasStringProperty,
  hasText,
  hasUri,
  isObjectRecord,
  isValidFavorites,
  isValidStoredFav,
  isValidStoredSource,
  sanitizeSources,
} from "#/helpers/utils/typePredicates";

describe("typePredicates", () => {
  it("isObjectRecord should narrow objects", () => {
    expect(isObjectRecord({ a: 1 })).toBe(true);
    expect(isObjectRecord(null)).toBe(false);
    expect(isObjectRecord("test")).toBe(false);
    expect(isObjectRecord([])).toBe(false);
  });

  it("hasStringProperty should validate string fields", () => {
    expect(hasStringProperty({ foo: "bar" }, "foo")).toBe(true);
    expect(hasStringProperty({ foo: 123 }, "foo")).toBe(false);
  });

  it("hasUri should validate uri field", () => {
    expect(hasUri({ uri: "at://post/1" })).toBe(true);
    expect(hasUri({ uri: 1 })).toBe(false);
  });

  it("hasCreatedAt should validate created_at field", () => {
    expect(hasCreatedAt({ created_at: "2026-01-01T12:00:00Z" })).toBe(true);
    expect(hasCreatedAt({ createdAt: "2026-01-01T12:00:00Z" })).toBe(false);
  });

  it("hasText should validate text field", () => {
    expect(hasText({ text: "hello" })).toBe(true);
    expect(hasText({ text: 42 })).toBe(false);
  });
});

describe("isValidStoredFav", () => {
  it("accepts article contentType", () => {
    expect(isValidStoredFav({ contentType: "article" })).toBe(true);
  });

  it("accepts insta contentType", () => {
    expect(isValidStoredFav({ contentType: "insta" })).toBe(true);
  });

  it("rejects unknown contentType", () => {
    expect(isValidStoredFav({ contentType: "video" })).toBe(false);
  });

  it("accepts podcast favorites", () => {
    // Saved by useFavorite on podcast episodes; a backup containing one
    // must still import.
    expect(isValidStoredFav({ contentType: "podcast" })).toBe(true);
  });

  it("rejects non-object", () => {
    expect(isValidStoredFav(null)).toBe(false);
    expect(isValidStoredFav("article")).toBe(false);
  });
});

describe("isValidStoredSource", () => {
  it("accepts object with string slug", () => {
    expect(isValidStoredSource({ slug: "my-source" })).toBe(true);
  });

  it("rejects object with non-string slug", () => {
    expect(isValidStoredSource({ slug: 42 })).toBe(false);
  });

  it("rejects missing slug", () => {
    expect(isValidStoredSource({})).toBe(false);
  });

  it("rejects non-object", () => {
    expect(isValidStoredSource(null)).toBe(false);
  });

  it("accepts source with a string date", () => {
    expect(
      isValidStoredSource({ slug: "s", date: "2026-01-01T00:00:00.000Z" }),
    ).toBe(true);
  });

  it("rejects source with a non-string date", () => {
    expect(isValidStoredSource({ slug: "s", date: 0 })).toBe(false);
    expect(isValidStoredSource({ slug: "s", date: null })).toBe(false);
  });

  it("accepts source with a string text", () => {
    expect(isValidStoredSource({ slug: "s", text: "label" })).toBe(true);
  });

  it("rejects source with a non-string text", () => {
    expect(isValidStoredSource({ slug: "s", text: 42 })).toBe(false);
  });

  it("accepts source with neither date nor text", () => {
    expect(isValidStoredSource({ slug: "s" })).toBe(true);
  });
});

describe("isValidFavorites", () => {
  it("accepts a map of valid favorites", () => {
    expect(
      isValidFavorites({
        abc: { contentType: "article" },
        def: { contentType: "insta" },
      }),
    ).toBe(true);
  });

  it("accepts an empty object", () => {
    expect(isValidFavorites({})).toBe(true);
  });

  it("rejects when any entry has an invalid contentType", () => {
    expect(
      isValidFavorites({
        abc: { contentType: "article" },
        bad: { contentType: "video" },
      }),
    ).toBe(false);
  });

  it("rejects non-object values", () => {
    expect(isValidFavorites(null)).toBe(false);
    expect(isValidFavorites([])).toBe(false);
  });
});

describe("sanitizeSources", () => {
  it("keeps a map of valid sources keyed by https URL unchanged", () => {
    const sources = { "https://example.com": { slug: "example" } };
    expect(sanitizeSources(sources)).toEqual({ sources, skipped: 0 });
  });

  it("accepts an empty object", () => {
    expect(sanitizeSources({})).toEqual({ sources: {}, skipped: 0 });
  });

  it("upgrades http:// keys to https://", () => {
    expect(
      sanitizeSources({
        "http://example.com/a": { slug: "x" },
        "HTTP://example.org": { slug: "y" },
      }),
    ).toEqual({
      sources: {
        "https://example.com/a": { slug: "x" },
        "https://example.org": { slug: "y" },
      },
      skipped: 0,
    });
  });

  it("skips entries with an unusable key or value and keeps the rest", () => {
    expect(
      sanitizeSources({
        "https://good.com": { slug: "good" },
        "example.com": { slug: "x" },
        "ftp://example.com": { slug: "x" },
        "https://bad.com": { slug: 99 },
      }),
    ).toEqual({
      sources: { "https://good.com": { slug: "good" } },
      skipped: 3,
    });
  });

  it("keeps the https entry when both variants of a URL are present", () => {
    const https = { slug: "https-entry" };
    const http = { slug: "http-entry" };
    expect(
      sanitizeSources({
        "http://example.com": http,
        "https://example.com": https,
      }),
    ).toEqual({ sources: { "https://example.com": https }, skipped: 1 });
    expect(
      sanitizeSources({
        "https://example.com": https,
        "http://example.com": http,
      }),
    ).toEqual({ sources: { "https://example.com": https }, skipped: 1 });
  });

  it("returns undefined for non-object values", () => {
    expect(sanitizeSources(null)).toBeUndefined();
    expect(sanitizeSources([])).toBeUndefined();
    expect(sanitizeSources("https://example.com")).toBeUndefined();
  });
});

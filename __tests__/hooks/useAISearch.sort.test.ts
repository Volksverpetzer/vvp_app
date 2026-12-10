import { describe, expect, it } from "@jest/globals";

import { formatResultDate, sortAISearchResults } from "#/hooks/useAISearch";
import type { AISearchResponse } from "#/types";

const hit = (url: string, date?: string): AISearchResponse => ({
  url: `https://example.org/${url}`,
  text: "",
  ...(date ? { date } : {}),
});

describe("sortAISearchResults", () => {
  const results = [
    hit("2018", "2018-09-15T10:07:55+00:00"),
    hit("undated-a"),
    hit("2026-07", "2026-07-06T10:22:03+00:00"),
    hit("2026-04", "2026-04-21T16:44:58+00:00"),
    hit("undated-b"),
  ];

  it("keeps the backend's order for relevance", () => {
    expect(sortAISearchResults(results, "relevance")).toBe(results);
  });

  it("sorts newest first with undated hits last in backend order", () => {
    expect(
      sortAISearchResults(results, "newest").map((r) => r.url.split("/").pop()),
    ).toEqual(["2026-07", "2026-04", "2018", "undated-a", "undated-b"]);
  });

  it("does not change the input array", () => {
    const copy = [...results];
    sortAISearchResults(results, "newest");
    expect(results).toEqual(copy);
  });
});

describe("formatResultDate", () => {
  it("formats the calendar date without leading zeros", () => {
    // Midday, so the calendar date is the same in every time zone.
    expect(formatResultDate("2018-09-05T12:00:00+00:00")).toBe("5.9.2018");
  });
});

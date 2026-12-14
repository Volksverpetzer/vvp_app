import { describe, expect, it, jest } from "@jest/globals";

import IntelligenceAPI from "#/helpers/network/IntelligenceAPI";
import * as Networking from "#/helpers/utils/networking";

jest.mock("#/helpers/utils/networking", () => ({
  __esModule: true,
  createClient: jest.fn(() => ({ defaults: { headers: { common: {} } } })),
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock("#/constants/Config", () => ({
  __esModule: true,
  default: { aiUrl: "https://ai.example.com" },
}));

const hit = (extra: Record<string, unknown>) => ({
  id: "1",
  title: "Titel",
  excerpt: "Auszug",
  url: "https://volksverpetzer.de/analyse/a/",
  distance: 0.1,
  rerank_score: 0.2,
  ...extra,
});

describe("IntelligenceAPI.vectorSearch result mapping", () => {
  it("passes on date and image", async () => {
    jest.spyOn(Networking, "post").mockResolvedValue({
      results: [
        hit({
          date: "2026-04-21T16:44:58+00:00",
          image: "https://volksverpetzer.de/wp-content/uploads/a.jpg",
        }),
      ],
    } as any);

    const [result] = await IntelligenceAPI.vectorSearch("Kriminalstatistik");

    expect(result).toEqual({
      url: "https://volksverpetzer.de/analyse/a/",
      text: "Auszug",
      title: "Titel",
      date: "2026-04-21T16:44:58+00:00",
      image: "https://volksverpetzer.de/wp-content/uploads/a.jpg",
    });
  });

  it("upgrades an http image to https", async () => {
    jest.spyOn(Networking, "post").mockResolvedValue({
      results: [hit({ image: "http://example.org/a.jpg" })],
    } as any);

    const [result] = await IntelligenceAPI.vectorSearch("q");

    expect(result.image).toBe("https://example.org/a.jpg");
  });

  it("leaves out null, missing or unusable date and image", async () => {
    jest.spyOn(Networking, "post").mockResolvedValue({
      results: [
        hit({ date: null, image: null }),
        hit({}),
        hit({ date: "kein Datum", image: "data:image/png;base64,AAAA" }),
      ],
    } as any);

    const results = await IntelligenceAPI.vectorSearch("q");

    for (const result of results) {
      expect(result).not.toHaveProperty("date");
      expect(result).not.toHaveProperty("image");
    }
  });
});

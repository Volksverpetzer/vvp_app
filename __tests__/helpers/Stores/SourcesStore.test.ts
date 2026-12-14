import { beforeEach, describe, expect, it, jest } from "@jest/globals";

import { Achievements } from "#/helpers/Achievements";
import BaseStore from "#/helpers/Storage";
import SourcesStore from "#/helpers/Stores/SourcesStore";

// Mock the dependencies
jest.mock("#/helpers/Storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    parseJSON: jest.fn(),
  },
}));

jest.mock("#/helpers/Achievements", () => ({
  __esModule: true,
  Achievements: {
    setAchievementValue: jest.fn(),
  },
}));

describe("SourcesStore", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Mock Date.toISOString to return a consistent value
    jest
      .spyOn(Date.prototype, "toISOString")
      .mockReturnValue("2023-01-01T12:00:00.000Z");
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("onAddSource", () => {
    it("does not save a non-https source", async () => {
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

      await SourcesStore.onAddSource(
        "http://example.com" as `https://${string}`,
        "test-slug",
      );

      expect(BaseStore.getItem).not.toHaveBeenCalled();
      expect(BaseStore.setItem).not.toHaveBeenCalled();
      expect(Achievements.setAchievementValue).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalled();
    });

    it("should add new source to empty storage", async () => {
      // Setup
      jest.spyOn(BaseStore, "getItem").mockResolvedValue(null);
      jest.spyOn(BaseStore, "parseJSON").mockReturnValue({});

      // Execute
      await SourcesStore.onAddSource(
        "https://example.com",
        "test-slug",
        "Test text",
      );

      // Assert
      const expectedSources = {
        "https://example.com": {
          slug: "test-slug",
          text: "Test text",
          date: "2023-01-01T12:00:00.000Z",
        },
      };
      expect(BaseStore.getItem).toHaveBeenCalledWith("sources");
      expect(BaseStore.parseJSON).toHaveBeenCalledWith(undefined, {});
      expect(BaseStore.setItem).toHaveBeenCalledWith(
        "sources",
        JSON.stringify(expectedSources),
      );
      expect(Achievements.setAchievementValue).toHaveBeenCalledWith(
        "checksource",
      );
    });

    it("should add new source to existing sources", async () => {
      // Setup
      const existingSources = {
        "https://existing.com": {
          slug: "existing-slug",
          text: "Existing text",
          date: "2023-01-01T10:00:00.000Z",
        },
      };
      jest
        .spyOn(BaseStore, "getItem")
        .mockResolvedValue(JSON.stringify(existingSources));
      jest.spyOn(BaseStore, "parseJSON").mockReturnValue(existingSources);

      // Execute
      await SourcesStore.onAddSource("https://new.com", "new-slug", "New text");

      // Assert
      const expectedSources = {
        "https://existing.com": {
          slug: "existing-slug",
          text: "Existing text",
          date: "2023-01-01T10:00:00.000Z",
        },
        "https://new.com": {
          slug: "new-slug",
          text: "New text",
          date: "2023-01-01T12:00:00.000Z",
        },
      };
      expect(BaseStore.setItem).toHaveBeenCalledWith(
        "sources",
        JSON.stringify(expectedSources),
      );
      expect(Achievements.setAchievementValue).toHaveBeenCalledWith(
        "checksource",
      );
    });

    it("should add source without text parameter", async () => {
      // Setup
      jest.spyOn(BaseStore, "getItem").mockResolvedValue(null);
      jest.spyOn(BaseStore, "parseJSON").mockReturnValue({});

      // Execute
      await SourcesStore.onAddSource("https://example.com", "test-slug");

      // Assert
      const expectedSources = {
        "https://example.com": {
          slug: "test-slug",
          text: undefined,
          date: "2023-01-01T12:00:00.000Z",
        },
      };
      expect(BaseStore.setItem).toHaveBeenCalledWith(
        "sources",
        JSON.stringify(expectedSources),
      );
      expect(Achievements.setAchievementValue).toHaveBeenCalledWith(
        "checksource",
      );
    });

    it("should overwrite existing source with same URL", async () => {
      // Setup
      const existingSources = {
        "https://example.com": {
          slug: "old-slug",
          text: "Old text",
          date: "2023-01-01T10:00:00.000Z",
        },
      };
      jest
        .spyOn(BaseStore, "getItem")
        .mockResolvedValue(JSON.stringify(existingSources));
      jest.spyOn(BaseStore, "parseJSON").mockReturnValue(existingSources);

      // Execute
      await SourcesStore.onAddSource(
        "https://example.com",
        "new-slug",
        "New text",
      );

      // Assert
      const expectedSources = {
        "https://example.com": {
          slug: "new-slug",
          text: "New text",
          date: "2023-01-01T12:00:00.000Z",
        },
      };
      expect(BaseStore.setItem).toHaveBeenCalledWith(
        "sources",
        JSON.stringify(expectedSources),
      );
      expect(Achievements.setAchievementValue).toHaveBeenCalledWith(
        "checksource",
      );
    });

    it("should handle undefined stored sources", async () => {
      // Setup
      jest.spyOn(BaseStore, "getItem").mockResolvedValue(undefined);
      jest.spyOn(BaseStore, "parseJSON").mockReturnValue({});

      // Execute
      await SourcesStore.onAddSource(
        "https://example.com",
        "test-slug",
        "Test text",
      );

      // Assert
      expect(BaseStore.parseJSON).toHaveBeenCalledWith(undefined, {});
      expect(Achievements.setAchievementValue).toHaveBeenCalledWith(
        "checksource",
      );
    });
  });

  describe("getAllSources", () => {
    it("should return parsed sources when data exists", async () => {
      // Setup
      const mockSources = {
        "https://example.com": {
          slug: "test-slug",
          text: "Test text",
          date: "2023-01-01T12:00:00.000Z",
        },
        "https://another.com": {
          slug: "another-slug",
          text: "Another text",
          date: "2023-01-01T13:00:00.000Z",
        },
      };
      jest
        .spyOn(BaseStore, "getItem")
        .mockResolvedValue(JSON.stringify(mockSources));
      jest.spyOn(BaseStore, "parseJSON").mockReturnValue(mockSources);

      // Execute
      const result = await SourcesStore.getAllSources();

      // Assert
      expect(BaseStore.getItem).toHaveBeenCalledWith("sources");
      expect(BaseStore.parseJSON).toHaveBeenCalledWith(
        JSON.stringify(mockSources),
        {},
      );
      expect(result).toEqual(mockSources);
    });

    it("should return empty object when no data exists", async () => {
      // Setup
      jest.spyOn(BaseStore, "getItem").mockResolvedValue(null);
      jest.spyOn(BaseStore, "parseJSON").mockReturnValue({});

      // Execute
      const result = await SourcesStore.getAllSources();

      // Assert
      expect(BaseStore.getItem).toHaveBeenCalledWith("sources");
      expect(BaseStore.parseJSON).toHaveBeenCalledWith(undefined, {});
      expect(result).toEqual({});
    });

    it("should return empty object when stored data is undefined", async () => {
      // Setup
      jest.spyOn(BaseStore, "getItem").mockResolvedValue(undefined);
      jest.spyOn(BaseStore, "parseJSON").mockReturnValue({});

      // Execute
      const result = await SourcesStore.getAllSources();

      // Assert
      expect(BaseStore.getItem).toHaveBeenCalledWith("sources");
      expect(BaseStore.parseJSON).toHaveBeenCalledWith(undefined, {});
      expect(result).toEqual({});
    });

    it("should handle malformed JSON gracefully", async () => {
      // Setup
      jest.spyOn(BaseStore, "getItem").mockResolvedValue("invalid json");
      jest.spyOn(BaseStore, "parseJSON").mockReturnValue({});

      // Execute
      const result = await SourcesStore.getAllSources();

      // Assert
      expect(BaseStore.parseJSON).toHaveBeenCalledWith("invalid json", {});
      expect(result).toEqual({});
    });
  });

  describe("concurrent writes", () => {
    it("keeps both sources when two are added before either write finishes", async () => {
      // Regression: onAddSource reads, merges and writes the whole object. Two
      // taps in quick succession both read the old object, and the second
      // write dropped the first source.
      let stored: string | null = null;
      jest
        .spyOn(BaseStore, "getItem")
        .mockImplementation(() => Promise.resolve(stored));
      jest
        .spyOn(BaseStore, "setItem")
        .mockImplementation(async (_key: string, value: string) => {
          await new Promise((resolve) => setTimeout(resolve, 5));
          stored = value;
        });
      jest
        .spyOn(BaseStore, "parseJSON")
        .mockImplementation((json, fallback) =>
          json ? JSON.parse(json as string) : fallback,
        );

      await Promise.all([
        SourcesStore.onAddSource("https://a.example/" as never, "slug", "A"),
        SourcesStore.onAddSource("https://b.example/" as never, "slug", "A"),
      ]);

      expect(Object.keys(JSON.parse(stored ?? "{}")).sort()).toEqual([
        "https://a.example/",
        "https://b.example/",
      ]);
    });
  });

  it("logs instead of throwing when adding a source fails", async () => {
    const error = new Error("disk full");
    jest.spyOn(BaseStore, "getItem").mockRejectedValue(error);
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await SourcesStore.onAddSource("https://a.example/" as never, "s");

    expect(consoleError).toHaveBeenCalledWith("Error adding source:", error);
  });

  describe("setStoredSources", () => {
    it("writes the given sources", async () => {
      const setItem = jest.spyOn(BaseStore, "setItem").mockResolvedValue();
      const sources = {
        "https://a.example/": { slug: "s", text: "A", date: "d" },
      } as never;

      await SourcesStore.setStoredSources(sources);

      expect(setItem).toHaveBeenCalledWith("sources", JSON.stringify(sources));
    });

    it("logs instead of throwing when saving fails", async () => {
      const error = new Error("disk full");
      jest.spyOn(BaseStore, "setItem").mockRejectedValue(error);
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      await SourcesStore.setStoredSources({} as never);

      expect(consoleError).toHaveBeenCalledWith("Error saving sources:", error);
    });
  });

  describe("removeSource", () => {
    const stored = {
      "https://a.example/": { slug: "s", text: "A", date: "d" },
      "https://b.example/": { slug: "s", text: "A", date: "d" },
    };

    beforeEach(() => {
      jest
        .spyOn(BaseStore, "getItem")
        .mockResolvedValue(JSON.stringify(stored));
      jest
        .spyOn(BaseStore, "parseJSON")
        .mockImplementation((json) => JSON.parse(json as string));
    });

    it("removes the source and keeps the others", async () => {
      const setItem = jest.spyOn(BaseStore, "setItem").mockResolvedValue();

      await SourcesStore.removeSource("https://a.example/" as never);

      expect(setItem).toHaveBeenCalledWith(
        "sources",
        JSON.stringify({ "https://b.example/": stored["https://b.example/"] }),
      );
    });

    it("does not write when the source isn't stored", async () => {
      const setItem = jest.spyOn(BaseStore, "setItem").mockResolvedValue();

      await SourcesStore.removeSource("https://c.example/" as never);

      expect(setItem).not.toHaveBeenCalled();
    });

    it("logs instead of throwing when removing fails", async () => {
      const error = new Error("disk full");
      jest.spyOn(BaseStore, "setItem").mockRejectedValue(error);
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      await SourcesStore.removeSource("https://a.example/" as never);

      expect(consoleError).toHaveBeenCalledWith(
        "Error removing source:",
        error,
      );
    });
  });

  it("keeps running queued changes after one fails", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    const setItem = jest
      .spyOn(BaseStore, "setItem")
      .mockRejectedValueOnce(new Error("disk full"))
      .mockResolvedValue();

    await Promise.all([
      SourcesStore.setStoredSources({} as never),
      SourcesStore.setStoredSources({} as never),
    ]);

    expect(setItem).toHaveBeenCalledTimes(2);
  });
});

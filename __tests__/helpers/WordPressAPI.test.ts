import { describe, expect, it, jest } from "@jest/globals";

import WordPressAPI from "#/helpers/network/WordPressAPI";
import * as Networking from "#/helpers/utils/networking";

describe("WordPressAPI", () => {
  // Networking get is used under the hood
  describe("getPosts", () => {
    it("calls networking.get with correct URL", async () => {
      // Mock Date.now() to return a fixed timestamp for testing
      const mockTimestamp = 1_234_567_890;
      const nowSpy = jest.spyOn(Date, "now").mockReturnValue(mockTimestamp);
      const getTimeSpy = jest
        .spyOn(Date.prototype, "getTime")
        .mockReturnValue(mockTimestamp);

      const spy = jest
        .spyOn(Networking, "get")
        .mockResolvedValue([{ id: 1 }] as any);
      const result = await WordPressAPI.getPosts(2);

      // We don't test the exact timestamp value since it's dynamic
      // but we verify the structure of the call
      expect(spy).toHaveBeenCalledWith(
        WordPressAPI["client"],
        `/wp-json/wp/v2/posts`,
        expect.objectContaining({
          params: expect.objectContaining({
            per_page: 10,
            page: 2,
            orderby: "date",
            order: "desc",
            _embed: "author",
            _: expect.any(Number), // We expect a timestamp but don't care about its exact value
          }),
          headers: expect.objectContaining({
            "Cache-Control": "no-cache, no-store, must-revalidate",
            Pragma: "no-cache",
            Expires: "0",
          }),
        }),
      );

      expect(result).toEqual([{ id: 1 }]);

      // Restore the original Date.now
      nowSpy.mockRestore();
      getTimeSpy.mockRestore();
      spy.mockRestore();
    });
  });

  describe("searchPosts", () => {
    it("calls networking.get with correct URL", async () => {
      const term = "foo";
      const spy = jest
        .spyOn(Networking, "get")
        .mockResolvedValue([{ id: 2 }] as any);
      const result = await WordPressAPI.searchPosts(term);
      expect(spy).toHaveBeenCalledWith(
        WordPressAPI["client"],
        `/wp-json/wp/v2/posts`,
        {
          params: {
            orderby: "relevance",
            search: term,
            page: 10,
            _embed: "author",
          },
          silentStatuses: [400],
        },
      );
      expect(result).toEqual([{ id: 2 }]);
      spy.mockRestore();
    });
  });

  describe("page past the last one", () => {
    const pageError = (code: string) =>
      new Networking.FetchError("Request failed with status 400", {
        status: 400,
        statusText: "Bad Request",
        url: "https://example.org/wp-json/wp/v2/posts",
        body: { code, data: { status: 400 } },
      });

    it("returns an empty list instead of failing (end of the feed)", async () => {
      const spy = jest
        .spyOn(Networking, "get")
        .mockRejectedValue(pageError("rest_post_invalid_page_number"));
      await expect(WordPressAPI.getPosts(6)).resolves.toEqual([]);
      await expect(
        WordPressAPI.create("https://example.org").getPosts(6),
      ).resolves.toEqual([]);
      await expect(
        WordPressAPI.create("https://example.org").searchPosts("foo", 6),
      ).resolves.toEqual([]);
      spy.mockRestore();
    });

    it("still fails on other 400 errors", async () => {
      const error = pageError("rest_invalid_param");
      const spy = jest.spyOn(Networking, "get").mockRejectedValue(error);
      await expect(WordPressAPI.getPosts(2)).rejects.toBe(error);
      spy.mockRestore();
    });
  });

  describe("getPost", () => {
    it("returns first item when data is non-empty", async () => {
      const item = { id: 3 };
      const spy = jest
        .spyOn(Networking, "get")
        .mockResolvedValue([item] as any);
      const result = await WordPressAPI.getPost("slug");
      expect(spy).toHaveBeenCalledWith(
        WordPressAPI["client"],
        `/wp-json/wp/v2/posts`,
        {
          params: {
            slug: "slug",
            _embed: "author",
          },
        },
      );
      expect(result).toBe(item);
      spy.mockRestore();
    });

    it("returns null when data is empty", async () => {
      const spy = jest.spyOn(Networking, "get").mockResolvedValue([] as any);
      const result = await WordPressAPI.getPost("slug");
      expect(result).toBeUndefined();
      spy.mockRestore();
    });
  });

  describe("getFeatureImage", () => {
    it("returns correct image and thumb when sizes provided", async () => {
      const sizes = {
        medium_large: { source_url: "mlarge" },
        medium: { source_url: "med" },
        thumbnail: { source_url: "thumb" },
      };
      const spy = jest
        .spyOn(Networking, "get")
        .mockResolvedValue({ media_details: { sizes } } as any);
      const { image, thumb } = await WordPressAPI.getFeatureImage("href");
      expect(image).toBe("mlarge");
      expect(thumb).toBe("thumb");
      expect(spy).toHaveBeenCalledWith(
        WordPressAPI["client"],
        "href",
        expect.objectContaining({
          params: { _fields: "source_url,media_details,meta" },
        }),
      );
      spy.mockRestore();
    });

    it("falls back to source_url when no intermediate sizes exist", async () => {
      // Prüfpunkt's WordPress returns an empty `sizes` object; only the
      // full-size original is available via the top-level source_url.
      const spy = jest.spyOn(Networking, "get").mockResolvedValue({
        source_url: "https://pruefpunkt.org/wp-content/uploads/full.png",
        media_details: { sizes: {} },
      } as any);
      const { image, thumb } = await WordPressAPI.getFeatureImage("href");
      expect(image).toBe("https://pruefpunkt.org/wp-content/uploads/full.png");
      expect(thumb).toBe("https://pruefpunkt.org/wp-content/uploads/full.png");
      spy.mockRestore();
    });
  });

  describe("extractImageCredit", () => {
    it("returns the credit when a source is present", () => {
      const credit = WordPressAPI.extractImageCredit({
        meta: {
          isc_image_source: "Media Tenor",
          isc_image_source_url: "https://example.com/source",
          isc_image_licence: "CC BY 4.0",
        },
      } as any);
      expect(credit).toEqual({
        source: "Media Tenor",
        sourceUrl: "https://example.com/source",
        licence: "CC BY 4.0",
      });
    });

    it("trims all fields and drops whitespace-only url/licence", () => {
      const credit = WordPressAPI.extractImageCredit({
        meta: {
          isc_image_source: "  Media Tenor  ",
          isc_image_source_url: "  https://example.com/source  ",
          isc_image_licence: "   ",
        },
      } as any);
      expect(credit).toEqual({
        source: "Media Tenor",
        sourceUrl: "https://example.com/source",
        licence: undefined,
      });
    });

    it("returns undefined when the source is empty or whitespace", () => {
      expect(
        WordPressAPI.extractImageCredit({
          meta: { isc_image_source: "   ", isc_image_source_url: "x" },
        } as any),
      ).toBeUndefined();
      expect(
        WordPressAPI.extractImageCredit({ meta: {} } as any),
      ).toBeUndefined();
      expect(WordPressAPI.extractImageCredit(undefined)).toBeUndefined();
    });
  });

  describe("getMediaCredit", () => {
    it("requests the media list endpoint on the article's own origin", async () => {
      const spy = jest
        .spyOn(Networking, "get")
        .mockResolvedValue([
          { id: 101850, meta: { isc_image_source: "Media Tenor" } },
        ] as any);

      const credit = await WordPressAPI.getMediaCredit(
        "101850",
        "https://volksverpetzer.de/aktuelles/some-article/",
      );

      expect(spy).toHaveBeenCalledWith(
        WordPressAPI["client"],
        "https://volksverpetzer.de/wp-json/wp/v2/media",
        expect.objectContaining({
          params: { include: "101850", per_page: 1, _fields: "id,meta" },
        }),
      );
      expect(credit).toEqual({
        source: "Media Tenor",
        sourceUrl: undefined,
        licence: undefined,
      });
      spy.mockRestore();
    });

    it("batches lookups from the same tick into one request per site", async () => {
      const spy = jest.spyOn(Networking, "get").mockImplementation(((
        _client: unknown,
        url: string,
      ) =>
        Promise.resolve(
          url.startsWith("https://volksverpetzer.de")
            ? [
                { id: 3, meta: { isc_image_source: "Three" } },
                { id: 1, meta: { isc_image_source: "One" } },
              ]
            : [{ id: 7, meta: { isc_image_source: "Seven" } }],
        )) as any);
      const article = "https://volksverpetzer.de/aktuelles/batched/";

      const credits = await Promise.all([
        WordPressAPI.getMediaCredit("3", article),
        WordPressAPI.getMediaCredit("1", article),
        // Same id twice shares the pending lookup.
        WordPressAPI.getMediaCredit("1", article),
        // Missing from the response, e.g. deleted media.
        WordPressAPI.getMediaCredit("2", article),
        WordPressAPI.getMediaCredit("7", "https://www.pruefpunkt.org/x/"),
      ]);

      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy).toHaveBeenCalledWith(
        WordPressAPI["client"],
        "https://volksverpetzer.de/wp-json/wp/v2/media",
        expect.objectContaining({
          params: { include: "1,2,3", per_page: 3, _fields: "id,meta" },
        }),
      );
      expect(credits.map((credit) => credit?.source)).toEqual([
        "Three",
        "One",
        "One",
        undefined,
        "Seven",
      ]);
      spy.mockRestore();
    });

    it("splits more ids than one page holds into several requests", async () => {
      const spy = jest.spyOn(Networking, "get").mockResolvedValue([] as any);
      const article = "https://volksverpetzer.de/aktuelles/many-images/";

      await Promise.all(
        Array.from({ length: 150 }, (_, index) =>
          WordPressAPI.getMediaCredit(String(5000 + index), article),
        ),
      );

      expect(spy).toHaveBeenCalledTimes(2);
      spy.mockRestore();
    });

    it("caches the result and does not re-request the same media", async () => {
      const spy = jest
        .spyOn(Networking, "get")
        .mockResolvedValue([
          { id: 999123, meta: { isc_image_source: "Cached Source" } },
        ] as any);

      const first = await WordPressAPI.getMediaCredit(
        "999123",
        "https://volksverpetzer.de/aktuelles/cached-article/",
      );
      const second = await WordPressAPI.getMediaCredit(
        "999123",
        "https://volksverpetzer.de/aktuelles/cached-article/",
      );

      expect(spy).toHaveBeenCalledTimes(1);
      expect(second).toEqual(first);
      spy.mockRestore();
    });

    it("does not cache a failed lookup", async () => {
      const spy = jest
        .spyOn(Networking, "get")
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce([
          { id: 424242, meta: { isc_image_source: "Retried" } },
        ] as any);
      const article = "https://volksverpetzer.de/aktuelles/retry/";

      await expect(
        WordPressAPI.getMediaCredit("424242", article),
      ).rejects.toThrow("offline");
      const credit = await WordPressAPI.getMediaCredit("424242", article);

      expect(credit?.source).toBe("Retried");
      expect(spy).toHaveBeenCalledTimes(2);
      spy.mockRestore();
    });
  });

  describe("create", () => {
    it("calls createClient with the given URL", () => {
      const spy = jest.spyOn(Networking, "createClient");
      WordPressAPI.create("https://www.pruefpunkt.org");
      expect(spy).toHaveBeenCalledWith("https://www.pruefpunkt.org");
      spy.mockRestore();
    });

    it("getPosts calls networking.get with correct params", async () => {
      const mockTimestamp = 1_234_567_890;
      const nowSpy = jest.spyOn(Date, "now").mockReturnValue(mockTimestamp);
      const spy = jest
        .spyOn(Networking, "get")
        .mockResolvedValue([{ id: 1 }] as any);

      const api = WordPressAPI.create("https://www.pruefpunkt.org");
      const result = await api.getPosts(3);

      expect(spy).toHaveBeenCalledWith(
        expect.anything(),
        `/wp-json/wp/v2/posts`,
        expect.objectContaining({
          params: expect.objectContaining({
            per_page: 10,
            page: 3,
            orderby: "date",
            order: "desc",
            _: mockTimestamp,
            _embed: "author",
          }),
          headers: expect.objectContaining({
            "Cache-Control": "no-cache, no-store, must-revalidate",
            Pragma: "no-cache",
            Expires: "0",
          }),
        }),
      );
      expect(result).toEqual([{ id: 1 }]);

      nowSpy.mockRestore();
      spy.mockRestore();
    });

    it("getPosts defaults to page 1", async () => {
      const spy = jest.spyOn(Networking, "get").mockResolvedValue([] as any);

      const api = WordPressAPI.create("https://www.pruefpunkt.org");
      await api.getPosts();

      expect(spy).toHaveBeenCalledWith(
        expect.anything(),
        `/wp-json/wp/v2/posts`,
        expect.objectContaining({
          params: expect.objectContaining({ page: 1 }),
        }),
      );
      spy.mockRestore();
    });

    it("searchPosts calls networking.get with correct params", async () => {
      const spy = jest
        .spyOn(Networking, "get")
        .mockResolvedValue([{ id: 2 }] as any);

      const api = WordPressAPI.create("https://www.pruefpunkt.org");
      const result = await api.searchPosts("faktencheck");

      expect(spy).toHaveBeenCalledWith(
        expect.anything(),
        `/wp-json/wp/v2/posts`,
        {
          params: {
            orderby: "relevance",
            search: "faktencheck",
            page: 1,
            _embed: "author",
          },
          silentStatuses: [400],
        },
      );
      expect(result).toEqual([{ id: 2 }]);
      spy.mockRestore();
    });

    it("searchPosts sorts by date for 'newest'", async () => {
      const spy = jest.spyOn(Networking, "get").mockResolvedValue([] as any);

      await WordPressAPI.create("https://www.pruefpunkt.org").searchPosts(
        "foo",
        1,
        undefined,
        "newest",
      );
      await WordPressAPI.searchPosts("foo", 1, undefined, "newest");

      for (const call of spy.mock.calls) {
        expect((call[2] as any).params.orderby).toBe("date");
      }
      expect(spy).toHaveBeenCalledTimes(2);
      spy.mockRestore();
    });

    it("searchPosts accepts a custom page number", async () => {
      const spy = jest.spyOn(Networking, "get").mockResolvedValue([] as any);

      const api = WordPressAPI.create("https://www.pruefpunkt.org");
      await api.searchPosts("foo", 5);

      expect(spy).toHaveBeenCalledWith(
        expect.anything(),
        `/wp-json/wp/v2/posts`,
        {
          params: {
            orderby: "relevance",
            search: "foo",
            page: 5,
            _embed: "author",
          },
          silentStatuses: [400],
        },
      );
      spy.mockRestore();
    });
  });

  describe("convertLoadProps", () => {
    const baseData = {
      title: { rendered: "Hello &amp; World" },
      yoast_head_json: { description: "Desc" },
      _links: { "wp:featuredmedia": [{ href: "h" }] },
      date: "d",
      link: "l",
      description: "",
      categories: [],
      id: 4,
      slug: "s",
      date_gmt: "dg",
      content: { rendered: "c" },
    };

    it("decodes title and sets description", () => {
      const article = WordPressAPI.convertLoadProps({
        ...baseData,
        authors: [],
      } as any);
      expect(article.title).toBe("Hello & World");
      expect(article.description).toBe("Desc");
      expect(article._links).toBe(baseData._links);
    });

    it("maps _embedded.author to authors when authors is absent", () => {
      const article = WordPressAPI.convertLoadProps({
        ...baseData,
        _embedded: { author: [{ name: "Bob", slug: "bob" }] },
      } as any);
      expect(article.authors).toEqual([{ display_name: "Bob", slug: "bob" }]);
    });

    it("uses explicit authors when present and non-empty", () => {
      const authors = [{ display_name: "Anna", slug: "anna" }];
      const article = WordPressAPI.convertLoadProps({
        ...baseData,
        authors,
        _embedded: { author: [{ name: "Bob", slug: "bob" }] },
      } as any);
      expect(article.authors).toEqual(authors);
    });

    it("carries the embedded author's archive link through", () => {
      const article = WordPressAPI.convertLoadProps({
        ...baseData,
        _embedded: {
          author: [
            { name: "Bob", slug: "bob", link: "https://x.org/autor/bob/" },
          ],
        },
      } as any);
      expect(article.authors).toEqual([
        {
          display_name: "Bob",
          slug: "bob",
          link: "https://x.org/autor/bob/",
        },
      ]);
    });

    it("adds the embedded link to explicit authors with the same slug", () => {
      const article = WordPressAPI.convertLoadProps({
        ...baseData,
        authors: [
          { display_name: "Anna", slug: "anna" },
          { display_name: "Zed", slug: "zed", link: "https://own/zed/" },
        ],
        _embedded: {
          author: [
            { name: "Anna", slug: "anna", link: "https://x.org/autor/anna/" },
            { name: "Zed", slug: "zed", link: "https://x.org/autor/zed/" },
          ],
        },
      } as any);
      expect(article.authors).toEqual([
        {
          display_name: "Anna",
          slug: "anna",
          link: "https://x.org/autor/anna/",
        },
        // An explicit link wins over the embedded one
        { display_name: "Zed", slug: "zed", link: "https://own/zed/" },
      ]);
    });

    it("falls back to empty array when neither authors nor _embedded.author is present", () => {
      const article = WordPressAPI.convertLoadProps({
        ...baseData,
      } as any);
      expect(article.authors).toEqual([]);
    });

    it("preserves reading_time when present in raw data", () => {
      const article = WordPressAPI.convertLoadProps({
        ...baseData,
        reading_time: 12,
      } as any);
      expect(article.reading_time).toBe(12);
    });

    it("leaves reading_time undefined when absent from raw data", () => {
      const article = WordPressAPI.convertLoadProps({
        ...baseData,
      } as any);
      expect(article.reading_time).toBeUndefined();
    });
  });
});

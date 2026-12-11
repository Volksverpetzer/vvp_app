import {
  algoliaCategory,
  algoliaExcerpt,
  algoliaMeta,
} from "#/screens/Search/components/AlgoliaSearchResultPost";

jest.mock("#/constants/Config", () => ({
  __esModule: true,
  default: { importantCats: { 23: "Aktuelles", 6463: "Faktencheck" } },
}));

describe("AlgoliaSearchResultPost helpers", () => {
  it("builds the feed's 'authors | date' meta line", () => {
    const hit = {
      objectID: "1",
      // 6.7.2026, 12:00 UTC
      post_date: Date.UTC(2026, 6, 6, 12) / 1000,
      taxonomies: { author: ["Erika Muster", "Gast Autorin"] },
      post_author: { display_name: "Volksverpetzer" },
    };
    expect(algoliaMeta(hit)).toBe("Erika Muster, Gast Autorin | 6.7.2026");
    expect(algoliaMeta({ objectID: "2" })).toBe("");
  });

  it("uses the excerpt as plain text, else the meta description", () => {
    expect(
      algoliaExcerpt({
        objectID: "1",
        post_excerpt: "<p>Fakten &amp;\n Zahlen</p>",
      }),
    ).toBe("Fakten & Zahlen");
    expect(
      algoliaExcerpt({
        objectID: "2",
        post_excerpt: "",
        yoast_seo_metadesc: "Beschreibung",
      }),
    ).toBe("Beschreibung");
  });

  it("only takes a category the feed also shows as a badge", () => {
    expect(
      algoliaCategory({
        objectID: "1",
        taxonomies: { category: ["Sonstiges", "Faktencheck"] },
      }),
    ).toBe("Faktencheck");
    expect(
      algoliaCategory({ objectID: "2", taxonomies: { category: ["X"] } }),
    ).toBeUndefined();
  });
});

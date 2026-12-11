import { act, fireEvent, render } from "@testing-library/react-native";
import { Image } from "expo-image";
import React from "react";

import { onLinkPress } from "#/helpers/Linking";
import { onShare } from "#/helpers/Sharing";
import AlgoliaSearchResultPost, {
  algoliaCategory,
  algoliaExcerpt,
  algoliaMeta,
} from "#/screens/Search/components/AlgoliaSearchResultPost";

jest.mock("expo-image", () => ({ Image: jest.fn(() => null) }));
jest.mock("expo-router", () => ({ useRouter: jest.fn(() => ({})) }));
jest.mock("#/helpers/Linking", () => ({ onLinkPress: jest.fn() }));
jest.mock("#/helpers/Sharing", () => ({ onShare: jest.fn() }));
jest.mock("#/hooks/useAppColorScheme", () => ({
  useAppColorScheme: jest.fn(() => "light"),
}));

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

describe("AlgoliaSearchResultPost", () => {
  const MockedImage = Image as unknown as jest.Mock;
  const hit = {
    objectID: "1",
    post_title: "Mord &amp; Statistik",
    post_excerpt: "<p>Der Blurb</p>",
    permalink: "https://volksverpetzer.de/analyse/x/",
    images: { social: { url: "https://volksverpetzer.de/x.png" } },
    taxonomies: { category: ["Faktencheck"] },
  };

  beforeEach(() => jest.clearAllMocks());

  it("shows title, blurb and category badge", async () => {
    const { getByText } = await render(<AlgoliaSearchResultPost hit={hit} />);
    expect(getByText("Mord & Statistik")).toBeTruthy();
    expect(getByText("Der Blurb")).toBeTruthy();
    expect(getByText("Faktencheck")).toBeTruthy();
  });

  it("opens the article on press and shares it on long press", async () => {
    const { getByRole } = await render(<AlgoliaSearchResultPost hit={hit} />);
    await fireEvent.press(getByRole("button"));
    expect(onLinkPress).toHaveBeenCalledWith(hit.permalink, {});
    await fireEvent(getByRole("button"), "longPress");
    expect(onShare).toHaveBeenCalledWith(hit.permalink, {
      location: "longPressPost",
    });
  });

  it("upgrades an http permalink instead of disabling the card", async () => {
    const { getByRole } = await render(
      <AlgoliaSearchResultPost
        hit={{ ...hit, permalink: "http://volksverpetzer.de/analyse/x/" }}
      />,
    );
    await fireEvent.press(getByRole("button"));
    expect(onLinkPress).toHaveBeenCalledWith(
      "https://volksverpetzer.de/analyse/x/",
      {},
    );
  });

  it("does nothing on press without a permalink", async () => {
    const { getByRole } = await render(
      <AlgoliaSearchResultPost hit={{ ...hit, permalink: undefined }} />,
    );
    await fireEvent.press(getByRole("button"));
    await fireEvent(getByRole("button"), "longPress");
    expect(onLinkPress).not.toHaveBeenCalled();
    expect(onShare).not.toHaveBeenCalled();
  });

  it("drops the image area when the image fails to load", async () => {
    const { rerender } = await render(<AlgoliaSearchResultPost hit={hit} />);
    const { onError } = MockedImage.mock.calls.at(-1)[0];
    await act(() => onError());
    MockedImage.mockClear();
    await rerender(<AlgoliaSearchResultPost hit={{ ...hit }} />);
    expect(MockedImage).not.toHaveBeenCalled();
  });
});

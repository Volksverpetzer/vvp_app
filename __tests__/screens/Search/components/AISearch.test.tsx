import { fireEvent, render } from "@testing-library/react-native";
import React from "react";

import { useAISearch } from "#/hooks/useAISearch";
import AISearch from "#/screens/Search/components/AISearch";
import type { AISearchResponse } from "#/types";

jest.mock("expo-router", () => ({ useRouter: jest.fn(() => ({})) }));
jest.mock("#/helpers/Linking", () => ({ onLinkPress: jest.fn() }));
jest.mock("expo-linking", () => ({
  parse: (url: string) => ({ hostname: new URL(url).hostname }),
}));
jest.mock("#/components/animations/FaktenBot", () => jest.fn(() => null));
jest.mock("#/components/Icons", () => ({ SafetyIcon: jest.fn(() => null) }));
jest.mock("#/components/buttons/BackToTopButton", () => jest.fn(() => null));
jest.mock("#/hooks/useAppColorScheme", () => ({
  useAppColorScheme: jest.fn(() => "light"),
}));

jest.mock("#/helpers/Sharing", () => ({ onShare: jest.fn() }));
jest.mock("#/components/bars/ShareBar", () => jest.fn(() => null));

// Renders each hit as title, meta line and image, so order and date are
// visible. The real AISearchResultPost and GenericPost stay in between.
jest.mock("#/components/posts/ArticleCard", () => {
  const { Text } = require("react-native");
  return jest.fn(({ title, meta, imageUrl }: any) => (
    <Text testID="hit">
      {title}|{meta}|{imageUrl ?? "-"}
    </Text>
  ));
});

jest.mock("#/hooks/useAISearch", () => ({
  ...jest.requireActual("#/hooks/useAISearch"),
  useAISearch: jest.fn(),
}));

const mockedUseAISearch = useAISearch as jest.MockedFunction<
  typeof useAISearch
>;

const withResults = (results: AISearchResponse[]) =>
  mockedUseAISearch.mockReturnValue({
    results,
    error: "",
    noResults: false,
    loadingMessage: "",
    reactionValue: 0,
    reload: jest.fn(),
  });

const props = {
  search: "Kriminalstatistik",
  setResultsLength: jest.fn(),
  setIsLoading: jest.fn(),
};

const hitTexts = (getAllByTestId: (id: string) => any[]) =>
  getAllByTestId("hit").map((node) =>
    [node.props.children].flat(Infinity).join(""),
  );

describe("AISearch", () => {
  beforeEach(() => jest.clearAllMocks());

  it("shows host, date and image, and sorts by date on 'Neueste'", async () => {
    withResults([
      {
        url: "https://volksverpetzer.de/aktuelles/rechte-statistiken/",
        title: "Alt",
        text: "",
        date: "2018-09-15T12:00:00+00:00",
        image: "https://volksverpetzer.de/old.jpg",
      },
      {
        url: "https://example.org/faktencheck/x/",
        title: "Ohne Datum",
        text: "",
      },
      {
        url: "https://volksverpetzer.de/analyse/anstieg-mord-statistik-deep-dive/",
        title: "Neu",
        text: "",
        date: "2026-07-06T12:00:00+00:00",
      },
    ]);

    const { getAllByTestId, getByText } = await render(<AISearch {...props} />);

    expect(hitTexts(getAllByTestId)).toEqual([
      "Alt|volksverpetzer.de · 15.9.2018|https://volksverpetzer.de/old.jpg",
      "Ohne Datum|example.org|-",
      "Neu|volksverpetzer.de · 6.7.2026|-",
    ]);

    await fireEvent.press(getByText("Neueste"));
    expect(hitTexts(getAllByTestId).map((t) => t.split("|")[0])).toEqual([
      "Neu",
      "Alt",
      "Ohne Datum",
    ]);

    await fireEvent.press(getByText("Relevanz"));
    expect(hitTexts(getAllByTestId).map((t) => t.split("|")[0])).toEqual([
      "Alt",
      "Ohne Datum",
      "Neu",
    ]);
  });

  it("goes back to 'Relevanz' when the same query is sent again", async () => {
    withResults([
      {
        url: "https://example.org/a/",
        title: "Alt",
        text: "",
        date: "2018-09-15T12:00:00+00:00",
      },
      {
        url: "https://example.org/b/",
        title: "Neu",
        text: "",
        date: "2026-07-06T12:00:00+00:00",
      },
    ]);
    const titles = (getAllByTestId: (id: string) => any[]) =>
      hitTexts(getAllByTestId).map((t) => t.split("|")[0]);

    const { getAllByTestId, getByText, rerender } = await render(
      <AISearch {...props} searchNonce={1} />,
    );
    await fireEvent.press(getByText("Neueste"));
    expect(titles(getAllByTestId)).toEqual(["Neu", "Alt"]);

    await rerender(<AISearch {...props} searchNonce={2} />);
    expect(titles(getAllByTestId)).toEqual(["Alt", "Neu"]);
  });

  it("hides the sort switch when no hit has a date", async () => {
    withResults([
      { url: "https://example.org/faktencheck/x/", title: "A", text: "" },
    ]);

    const { queryByText } = await render(<AISearch {...props} />);

    expect(queryByText("Neueste")).toBeNull();
  });
});

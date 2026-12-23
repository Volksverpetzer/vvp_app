import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import React from "react";

import AlgoliaSearchResults from "#/screens/Search/components/AlgoliaSearch";

const mockSearchSingleIndex = jest.fn();
const mockSearchClient = jest.fn(() => ({
  searchSingleIndex: mockSearchSingleIndex,
}));
jest.mock("@algolia/client-search", () => ({
  searchClient: (...args: unknown[]) =>
    (mockSearchClient as (...a: unknown[]) => unknown)(...args),
}));

jest.mock("#/constants/Config", () => ({
  __esModule: true,
  default: {
    algolia: {
      appId: "APP",
      searchKey: "KEY",
      indexName: "INDEX",
      newestIndexName: "INDEX_NEWEST",
    },
  },
}));
const mockAlgoliaConfig = jest.requireMock("#/constants/Config").default
  .algolia as { newestIndexName?: string };

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("#/helpers/Linking", () => ({ onLinkPress: jest.fn() }));
jest.mock("#/constants/GlobalStyles", () => ({
  globalStyles: { container: {} },
}));
jest.mock("#/constants/Spacing", () => ({ spacing: { xl: 16 } }));
jest.mock("#/components/Icons", () => ({ SearchIcon: jest.fn(() => null) }));
jest.mock("#/components/buttons/BackToTopButton", () => jest.fn(() => null));
jest.mock("#/hooks/useBackToTop", () => ({
  useBackToTop: () => ({ onScroll: jest.fn(), visible: false }),
}));
jest.mock("#/components/ui/UiText", () => {
  const { Text } = require("react-native");
  return jest.fn(({ children }: any) => <Text>{children}</Text>);
});
jest.mock("#/components/ui/UiSpinner", () => {
  const { Text } = require("react-native");
  return jest.fn(({ text }: any) => <Text testID="spinner">{text}</Text>);
});
jest.mock("#/components/ui/UiEmptyState", () => {
  const { Text } = require("react-native");
  return jest.fn(({ children }: any) => <Text testID="empty">{children}</Text>);
});
jest.mock("#/components/ui/UiButton", () => {
  const { Pressable, Text } = require("react-native");
  return jest.fn(({ label, onPress }: any) => (
    <Pressable testID="retry" accessibilityRole="button" onPress={onPress}>
      <Text>{label}</Text>
    </Pressable>
  ));
});
jest.mock("#/components/ui/UiErrorCard", () => {
  const { Text } = require("react-native");
  return jest.fn(({ text }: any) => <Text testID="error">{text}</Text>);
});
// Expose what each card gets instead of rendering the whole card.
jest.mock("#/components/posts/GenericPost", () => {
  const { Text } = require("react-native");
  return jest.fn(({ data, contentFavIdentifier, shareable }: any) => (
    <Text testID="result">
      {data.hit.post_title}|{contentFavIdentifier ?? "-"}|
      {shareable?.[0]?.url ?? "-"}
    </Text>
  ));
});

const flushDebounce = () => act(() => jest.advanceTimersByTimeAsync(300));

const resultText = (node: any) => [node.props.children].flat().join("");

describe("AlgoliaSearchResults", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockSearchSingleIndex.mockReset();
  });
  afterEach(() => jest.useRealTimers());

  it("creates the client lazily from the variant's Algolia config", async () => {
    mockSearchSingleIndex.mockResolvedValue({
      hits: [
        { objectID: "1", post_title: "Treffer", post_date: 1_780_000_000 },
      ],
    });
    const onResultsLength = jest.fn();
    // Nothing is created while merely importing / for too-short queries
    await render(
      <AlgoliaSearchResults
        searchString="a"
        onResultsLength={onResultsLength}
      />,
    );
    expect(mockSearchClient).not.toHaveBeenCalled();

    const { getAllByTestId } = await render(
      <AlgoliaSearchResults
        searchString="treffer"
        onResultsLength={onResultsLength}
      />,
    );
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));

    expect(mockSearchClient).toHaveBeenCalledWith("APP", "KEY");
    expect(mockSearchSingleIndex).toHaveBeenCalledWith({
      indexName: "INDEX",
      searchParams: {
        query: "treffer",
        hitsPerPage: 10,
        analyticsTags: ["app"],
      },
    });
    expect(onResultsLength).toHaveBeenCalledWith(1);
  });

  it("queries the date-sorted replica on 'Neueste'", async () => {
    mockSearchSingleIndex.mockResolvedValue({
      hits: [{ objectID: "1", post_title: "Treffer", post_date: 1 }],
    });
    const { getByText, getAllByTestId } = await render(
      <AlgoliaSearchResults searchString="treffer" />,
    );
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    expect(mockSearchSingleIndex.mock.calls[0][0].indexName).toBe("INDEX");

    await fireEvent.press(getByText("Neueste"));
    // The switch stays visible while the other order loads
    expect(getByText("Neueste")).toBeTruthy();
    await flushDebounce();
    await waitFor(() => expect(mockSearchSingleIndex).toHaveBeenCalledTimes(2));
    expect(mockSearchSingleIndex.mock.calls[1][0].indexName).toBe(
      "INDEX_NEWEST",
    );
  });

  it("goes back to 'Relevanz' when a search is sent again", async () => {
    mockSearchSingleIndex.mockResolvedValue({
      hits: [{ objectID: "1", post_title: "Treffer", post_date: 1 }],
    });
    const { getByText, getAllByTestId, rerender } = await render(
      <AlgoliaSearchResults searchString="treffer" searchNonce={1} />,
    );
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    await fireEvent.press(getByText("Neueste"));
    await flushDebounce();
    await waitFor(() => expect(mockSearchSingleIndex).toHaveBeenCalledTimes(2));

    await rerender(
      <AlgoliaSearchResults searchString="treffer" searchNonce={2} />,
    );
    await flushDebounce();
    await waitFor(() => expect(mockSearchSingleIndex).toHaveBeenCalledTimes(3));
    expect(mockSearchSingleIndex.mock.calls[2][0].indexName).toBe("INDEX");
  });

  it("hides the sort switch without a date-sorted replica", async () => {
    const newest = mockAlgoliaConfig.newestIndexName;
    delete mockAlgoliaConfig.newestIndexName;
    try {
      mockSearchSingleIndex.mockResolvedValue({
        hits: [{ objectID: "1", post_title: "Treffer", post_date: 1 }],
      });
      const { queryByText, getAllByTestId } = await render(
        <AlgoliaSearchResults searchString="treffer" />,
      );
      await flushDebounce();
      await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
      expect(queryByText("Neueste")).toBeNull();
    } finally {
      mockAlgoliaConfig.newestIndexName = newest;
    }
  });

  it("shows an error card when the search fails", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockSearchSingleIndex.mockRejectedValue(new Error("boom"));
    const { getByTestId } = await render(
      <AlgoliaSearchResults searchString="fehler" />,
    );
    await flushDebounce();
    await waitFor(() => expect(getByTestId("error")).toBeTruthy());
    consoleError.mockRestore();
  });

  it("searches again when the retry button is pressed", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockSearchSingleIndex
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({
        hits: [{ objectID: "1", post_title: "Treffer", post_date: 1 }],
      });
    const { getByTestId, getAllByTestId } = await render(
      <AlgoliaSearchResults searchString="fehler" />,
    );
    await flushDebounce();
    await waitFor(() => expect(getByTestId("error")).toBeTruthy());

    await fireEvent.press(getByTestId("retry"));
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    expect(mockSearchSingleIndex).toHaveBeenCalledTimes(2);
    consoleError.mockRestore();
  });

  it("searches again when the same query is resubmitted", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockSearchSingleIndex
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({
        hits: [{ objectID: "1", post_title: "Treffer", post_date: 1 }],
      });
    const { getByTestId, getAllByTestId, rerender } = await render(
      <AlgoliaSearchResults searchString="fehler" searchNonce={1} />,
    );
    await flushDebounce();
    await waitFor(() => expect(getByTestId("error")).toBeTruthy());

    await rerender(
      <AlgoliaSearchResults searchString="fehler" searchNonce={2} />,
    );
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    expect(mockSearchSingleIndex).toHaveBeenCalledTimes(2);
    consoleError.mockRestore();
  });

  it("shows the empty state when nothing matches", async () => {
    mockSearchSingleIndex.mockResolvedValue({ hits: [] });
    const { getByTestId } = await render(
      <AlgoliaSearchResults searchString="nichts" />,
    );
    await flushDebounce();
    await waitFor(() => expect(getByTestId("empty")).toBeTruthy());
  });

  it("shows each hit as a feed card that can be shared and saved", async () => {
    mockSearchSingleIndex.mockResolvedValue({
      hits: [
        {
          objectID: "1",
          post_title: "Treffer",
          permalink: "https://volksverpetzer.de/aktuelles/mein-artikel/",
        },
      ],
    });
    const { getAllByTestId } = await render(
      <AlgoliaSearchResults searchString="treffer" />,
    );
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    expect(resultText(getAllByTestId("result")[0])).toBe(
      "Treffer|mein-artikel|https://volksverpetzer.de/aktuelles/mein-artikel/",
    );
  });
});

import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import React from "react";
import { Animated } from "react-native";

import WordPressAPI from "#/helpers/network/WordPressAPI";
import WpSearchResults from "#/screens/Search/components/WpSearch";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock("#/helpers/Linking", () => ({ onLinkPress: jest.fn() }));

jest.mock("#/helpers/network/WordPressAPI", () => {
  const actual = jest.requireActual("#/helpers/network/WordPressAPI").default;
  return {
    __esModule: true,
    default: {
      searchPosts: jest.fn(),
      convertLoadProps: actual.convertLoadProps,
    },
  };
});

jest.mock("#/constants/GlobalStyles", () => ({
  globalStyles: { container: {} },
}));
jest.mock("#/constants/Spacing", () => ({ spacing: { xl: 16 } }));
jest.mock("#/components/Icons", () => ({ SearchIcon: jest.fn(() => null) }));
jest.mock("#/components/buttons/BackToTopButton", () => {
  const { Pressable } = require("react-native");
  return jest.fn(({ onPress }: any) => (
    <Pressable
      testID="back-to-top"
      accessibilityRole="button"
      onPress={onPress}
    />
  ));
});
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

// Expose what each card gets instead of rendering the feed's ArticlePost.
jest.mock("#/components/posts/GenericPost", () => {
  const { Text } = require("react-native");
  return jest.fn(({ data, contentFavIdentifier, contentType }: any) => (
    <Text testID="result">
      {data.article.title}|{contentFavIdentifier}|{contentType}
    </Text>
  ));
});

const searchPosts = WordPressAPI.searchPosts as jest.Mock;

const post = (over: Record<string, unknown> = {}) => ({
  id: 1,
  link: "https://www.mimikama.org/mein-artikel/",
  date: "2026-09-28T06:05:00",
  date_gmt: "2026-09-28T04:05:00",
  slug: "mein-artikel",
  title: { rendered: "Titel &amp; Mehr" },
  excerpt: { rendered: "<p>Ein Auszug mit <b>Markup</b> [&hellip;]</p>" },
  ...over,
});

const renderSearch = async (
  searchString: string,
  onResultsLength = jest.fn(),
) => {
  const utils = await render(
    <WpSearchResults
      searchString={searchString}
      onResultsLength={onResultsLength}
    />,
  );
  return { ...utils, onResultsLength };
};

// Let the 300ms debounce elapse
const flushDebounce = () => act(() => jest.advanceTimersByTimeAsync(300));

describe("WpSearchResults", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  it("does not search for queries under 2 characters", async () => {
    const { queryByTestId } = await renderSearch("a");
    await flushDebounce();
    expect(searchPosts).not.toHaveBeenCalled();
    expect(queryByTestId("spinner")).toBeNull();
    expect(queryByTestId("empty")).toBeNull();
  });

  it("debounces, shows results and reports the count", async () => {
    searchPosts.mockResolvedValue([post(), post({ id: 2 })]);
    const { getByTestId, getAllByTestId, onResultsLength } =
      await renderSearch("betrug");

    expect(getByTestId("spinner")).toBeTruthy();
    expect(searchPosts).not.toHaveBeenCalled();
    await flushDebounce();

    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(2));
    expect(searchPosts).toHaveBeenCalledWith(
      "betrug",
      1,
      expect.any(AbortSignal),
      "relevance",
    );
    expect(onResultsLength).toHaveBeenCalledWith(2);
    // The feed's article card, entities decoded, saveable by slug
    expect([getAllByTestId("result")[0].props.children].flat().join("")).toBe(
      "Titel & Mehr|mein-artikel|article",
    );
  });

  it("loads the newest matches from WordPress on 'Neueste'", async () => {
    searchPosts.mockResolvedValue([post()]);
    const { getByText, getAllByTestId } = await renderSearch("betrug");
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));

    await fireEvent.press(getByText("Neueste"));
    // The switch stays visible while the other order loads
    expect(getByText("Neueste")).toBeTruthy();
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    expect(searchPosts).toHaveBeenLastCalledWith(
      "betrug",
      1,
      expect.any(AbortSignal),
      "newest",
    );
  });

  it("goes back to 'Relevanz' when a search is sent again", async () => {
    searchPosts.mockResolvedValue([post()]);
    const { getByText, getAllByTestId, rerender } = await render(
      <WpSearchResults searchString="betrug" searchNonce={1} />,
    );
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    await fireEvent.press(getByText("Neueste"));
    await flushDebounce();
    await waitFor(() => expect(searchPosts).toHaveBeenCalledTimes(2));

    await rerender(<WpSearchResults searchString="betrug" searchNonce={2} />);
    await flushDebounce();
    await waitFor(() => expect(searchPosts).toHaveBeenCalledTimes(3));
    expect(searchPosts.mock.calls[2][3]).toBe("relevance");
  });

  it("shows the empty state when nothing matches", async () => {
    searchPosts.mockResolvedValue([]);
    const { getByTestId, onResultsLength } = await renderSearch("nichts");
    await flushDebounce();
    await waitFor(() => expect(getByTestId("empty")).toBeTruthy());
    expect(onResultsLength).toHaveBeenCalledWith(0);
  });

  it("shows an error card when the request fails", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    searchPosts.mockRejectedValue(new Error("boom"));
    const { getByTestId, onResultsLength } = await renderSearch("fehler");
    await flushDebounce();
    await waitFor(() => expect(getByTestId("error")).toBeTruthy());
    expect(onResultsLength).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("searches again when the retry button is pressed", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    searchPosts
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([post()]);
    const { getByTestId, getAllByTestId, onResultsLength } =
      await renderSearch("fehler");
    await flushDebounce();
    await waitFor(() => expect(getByTestId("error")).toBeTruthy());

    await fireEvent.press(getByTestId("retry"));
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    expect(searchPosts).toHaveBeenCalledTimes(2);
    expect(onResultsLength).toHaveBeenCalledWith(1);
    consoleError.mockRestore();
  });

  it("searches again when the same query is resubmitted", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    searchPosts
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([post()]);
    const { getByTestId, getAllByTestId, rerender } = await render(
      <WpSearchResults searchString="fehler" searchNonce={1} />,
    );
    await flushDebounce();
    await waitFor(() => expect(getByTestId("error")).toBeTruthy());

    await rerender(<WpSearchResults searchString="fehler" searchNonce={2} />);
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    expect(searchPosts).toHaveBeenCalledTimes(2);
    consoleError.mockRestore();
  });

  it("sends one request when the nonce changes within the debounce", async () => {
    // SearchManager bumps the nonce right after mount for a tagged search
    searchPosts.mockResolvedValue([post()]);
    const { getAllByTestId, rerender } = await render(
      <WpSearchResults searchString="tag" searchNonce={0} />,
    );
    await rerender(<WpSearchResults searchString="tag" searchNonce={1} />);
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));
    expect(searchPosts).toHaveBeenCalledTimes(1);
  });

  it("aborts the in-flight request when the query changes", async () => {
    searchPosts.mockImplementation(
      (_q: string, _p: number, signal: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { rerender, queryByTestId } = await renderSearch("erste");
    await flushDebounce();
    const signal = searchPosts.mock.calls[0][2] as AbortSignal;

    await rerender(<WpSearchResults searchString="zweite" />);
    expect(signal.aborted).toBe(true);
    // The aborted request must not surface as an error
    expect(queryByTestId("error")).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("ignores a response that arrives after the query changed", async () => {
    let resolveFirst: (posts: unknown[]) => void = () => {};
    searchPosts.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    );
    searchPosts.mockResolvedValueOnce([post({ id: 9 })]);
    const onResultsLength = jest.fn();
    const { rerender, getAllByTestId } = await renderSearch(
      "erste",
      onResultsLength,
    );
    await flushDebounce();

    await rerender(
      <WpSearchResults
        searchString="zweite"
        onResultsLength={onResultsLength}
      />,
    );
    await flushDebounce();
    await waitFor(() => expect(getAllByTestId("result")).toHaveLength(1));

    // The stale first response must not overwrite the newer results
    await act(() => {
      resolveFirst([post(), post({ id: 2 })]);
    });
    expect(getAllByTestId("result")).toHaveLength(1);
    expect(onResultsLength).toHaveBeenCalledTimes(1);
  });

  it("scrolls the list back to the top", async () => {
    searchPosts.mockResolvedValue([post()]);
    const { getByTestId } = await renderSearch("scroll");
    await flushDebounce();
    await waitFor(() => getByTestId("back-to-top"));
    await fireEvent.press(getByTestId("back-to-top"));
  });

  it("reports the list's scroll offset so the search header can collapse", async () => {
    searchPosts.mockResolvedValue([post()]);
    const scrollOffsetY = new Animated.Value(0);
    const { getByTestId } = await render(
      <WpSearchResults
        searchString="scroll"
        onResultsLength={jest.fn()}
        scrollOffsetY={scrollOffsetY}
      />,
    );
    await flushDebounce();
    await waitFor(() => getByTestId("result"));
    // scroll is a direct event in React Native, so fire it on the scroll view host itself
    let list = getByTestId("result").parent;
    while (list && list.type !== "RCTScrollView") list = list.parent;
    await act(() => {
      fireEvent.scroll(list!, {
        nativeEvent: { contentOffset: { y: 75 } },
      });
    });
    // @ts-expect-error __getValue is internal but the only synchronous read
    expect(scrollOffsetY.__getValue()).toBe(75);
  });
});

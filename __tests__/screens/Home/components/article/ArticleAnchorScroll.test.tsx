import { act, fireEvent, render } from "@testing-library/react-native";
import React from "react";
import { ScrollView } from "react-native";

import ArticleScreen from "#/screens/Home/components/article/Article";
import type { ArticleProperties } from "#/types";

// Analytics / side-effect sinks we assert on.
const mockRegisterEvent = jest.fn();
const mockSetAchievement = jest.fn();
const mockSetScrollPosition = jest.fn();
const mockGetScrollPosition = jest.fn(() => Promise.resolve(0));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: jest.fn(),
}));

// Child components are irrelevant to the scroll-tracking logic under test.
// Body renders long articles in chunks and reports when the last one is in.
let mockBodyFinishesRendering = true;
jest.mock("#/screens/Home/components/article/Body", () => {
  const { useLayoutEffect } = jest.requireActual("react");
  return jest.fn(({ onRendered }: { onRendered?: () => void }) => {
    useLayoutEffect(() => {
      if (mockBodyFinishesRendering) onRendered?.();
    }, [onRendered]);
    return null;
  });
});
jest.mock("#/screens/Home/components/article/Header", () =>
  jest.fn(() => null),
);
jest.mock("#/screens/Home/components/article/Recommended", () =>
  jest.fn(() => null),
);
jest.mock("#/components/views/Footer", () => jest.fn(() => null));
jest.mock("#/components/bars/NavBar", () => jest.fn(() => null));
jest.mock("#/components/buttons/BackToTopButton", () => jest.fn(() => null));

jest.mock("#/helpers/network/Analytics", () => ({
  registerEvent: (...args: unknown[]) => mockRegisterEvent(...args),
}));
jest.mock("#/helpers/network/Engagement", () => ({
  registerViews: jest.fn(),
}));
jest.mock("#/helpers/Achievements", () => ({
  Achievements: {
    setAchievementValue: (...args: unknown[]) => mockSetAchievement(...args),
  },
}));
jest.mock("#/helpers/Stores/PersonalStore", () => ({
  __esModule: true,
  default: {
    getScrollPosition: () => mockGetScrollPosition(),
    setScrollPosition: (...args: unknown[]) => mockSetScrollPosition(...args),
  },
}));
jest.mock("#/helpers/Statistics", () => ({
  __esModule: true,
  default: { countArticleRead: jest.fn() },
}));
jest.mock("#/helpers/Linking", () => ({ onLinkPress: jest.fn() }));
jest.mock("#/helpers/Sharing", () => ({ onShare: jest.fn() }));
jest.mock("#/helpers/utils/feeds", () => ({
  findSecondaryWpFeed: jest.fn(() => undefined),
}));
jest.mock("#/hooks/useAppColorScheme", () => ({
  useAppColorScheme: () => "light",
}));
jest.mock("#/hooks/useBackToTop", () => ({
  useBackToTop: () => ({ onScroll: jest.fn(), visible: false }),
}));
jest.mock("#/constants/Config", () => ({
  __esModule: true,
  default: { wpUrl: "https://volksverpetzer.de", feeds: { wp: [] } },
}));

const article = {
  slug: "afd-fraktion-extrem",
  title: "T",
  imageUrl: "",
  link: "https://volksverpetzer.de/analyse/afd-fraktion-extrem/",
  date: "2025-05-01",
  content: { rendered: "<p>Body</p>" },
} as unknown as ArticleProperties;

// A scroll event 80% down the article (past the 70% FullRead threshold).
const scrollTo80 = {
  nativeEvent: {
    contentOffset: { x: 0, y: 800 },
    contentSize: { height: 1000, width: 400 },
    layoutMeasurement: { height: 800, width: 400 },
  },
};

const renderAndScroll = async (anchor?: string) => {
  const view = await render(
    <ArticleScreen article={article} anchor={anchor} />,
  );
  const scrollView = await view.findByTestId("article-scroll");
  await fireEvent.scroll(scrollView, scrollTo80);
  return { view, scrollView };
};

describe("ArticleScreen anchor scroll tracking", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBodyFinishesRendering = true;
  });

  it("records a FullRead and saves position on a genuine user scroll", async () => {
    await renderAndScroll(undefined);

    expect(mockRegisterEvent).toHaveBeenCalledWith(article.link, "FullRead");
    expect(mockSetAchievement).toHaveBeenCalledWith("reader", true);
    expect(mockSetScrollPosition).toHaveBeenCalled();
  });

  it("suppresses read tracking while auto-aligning on a deep-link anchor", async () => {
    // The programmatic anchor jump drives onScroll; it must not count as a
    // read, grant the achievement, or clobber the saved reading position.
    await renderAndScroll("quellen");

    expect(mockRegisterEvent).not.toHaveBeenCalledWith(
      article.link,
      "FullRead",
    );
    expect(mockSetAchievement).not.toHaveBeenCalled();
    expect(mockSetScrollPosition).not.toHaveBeenCalled();
  });

  it("resumes read tracking once the user takes over scrolling", async () => {
    const { scrollView } = await renderAndScroll("quellen");

    // User drag ends the auto-align; subsequent scrolls are real reading.
    await fireEvent(scrollView, "scrollBeginDrag", scrollTo80);
    await fireEvent.scroll(scrollView, scrollTo80);

    expect(mockRegisterEvent).toHaveBeenCalledWith(article.link, "FullRead");
    expect(mockSetScrollPosition).toHaveBeenCalled();
  });

  it("does not track reading while the body is still rendering", async () => {
    // Progress against a partially rendered body would be overstated.
    mockBodyFinishesRendering = false;
    await renderAndScroll(undefined);

    expect(mockRegisterEvent).not.toHaveBeenCalledWith(
      article.link,
      "FullRead",
    );
    expect(mockSetScrollPosition).not.toHaveBeenCalled();
  });
});

describe("ArticleScreen saved reading position", () => {
  const scrollToSpy = jest.spyOn(ScrollView.prototype, "scrollTo");

  beforeEach(() => {
    jest.clearAllMocks();
    mockBodyFinishesRendering = true;
    mockGetScrollPosition.mockResolvedValue(0.5);
  });

  const renderAndResize = async (anchor?: string) => {
    const view = await render(
      <ArticleScreen article={article} anchor={anchor} />,
    );
    const scrollView = await view.findByTestId("article-scroll");
    await fireEvent(scrollView, "contentSizeChange", 400, 2000);
    return scrollView;
  };

  it("restores the saved position against the full content height", async () => {
    await renderAndResize();

    expect(scrollToSpy).toHaveBeenCalledWith({ y: 1000, animated: false });
  });

  it("waits for the whole body before restoring", async () => {
    mockBodyFinishesRendering = false;
    await renderAndResize();

    expect(mockGetScrollPosition).not.toHaveBeenCalled();
    expect(scrollToSpy).not.toHaveBeenCalledWith({
      y: 1000,
      animated: false,
    });
  });

  it("does not restore once the reader started scrolling", async () => {
    const view = await render(<ArticleScreen article={article} />);
    const scrollView = await view.findByTestId("article-scroll");
    await fireEvent(scrollView, "scrollBeginDrag", scrollTo80);
    await fireEvent(scrollView, "contentSizeChange", 400, 2000);

    expect(mockGetScrollPosition).not.toHaveBeenCalled();
  });

  it("drops a restore whose storage read finishes after the reader scrolled", async () => {
    let resolvePosition: (progress: number) => void = () => {};
    mockGetScrollPosition.mockReturnValue(
      new Promise<number>((resolve) => {
        resolvePosition = resolve;
      }),
    );
    const scrollView = await renderAndResize();
    expect(mockGetScrollPosition).toHaveBeenCalledTimes(1);

    await fireEvent(scrollView, "scrollBeginDrag", scrollTo80);
    await act(async () => {
      resolvePosition(0.5);
      await Promise.resolve();
    });

    expect(scrollToSpy).not.toHaveBeenCalledWith({
      y: 1000,
      animated: false,
    });
  });

  // react-native-web fires no scrollBeginDrag for wheel/trackpad scrolling,
  // only scroll events.
  it("does not restore after the reader scrolled without a drag (web wheel)", async () => {
    const view = await render(<ArticleScreen article={article} />);
    const scrollView = await view.findByTestId("article-scroll");
    await fireEvent.scroll(scrollView, scrollTo80);
    await fireEvent(scrollView, "contentSizeChange", 400, 2000);

    expect(mockGetScrollPosition).not.toHaveBeenCalled();
  });

  it("drops a pending restore when the reader scrolls without a drag (web wheel)", async () => {
    let resolvePosition: (progress: number) => void = () => {};
    mockGetScrollPosition.mockReturnValue(
      new Promise<number>((resolve) => {
        resolvePosition = resolve;
      }),
    );
    const scrollView = await renderAndResize();

    await fireEvent.scroll(scrollView, scrollTo80);
    await act(async () => {
      resolvePosition(0.5);
      await Promise.resolve();
    });

    expect(scrollToSpy).not.toHaveBeenCalledWith({
      y: 1000,
      animated: false,
    });
  });

  it("still restores when nothing moved the view", async () => {
    const view = await render(<ArticleScreen article={article} />);
    const scrollView = await view.findByTestId("article-scroll");
    // A scroll event at the top (e.g. on mount) isn't reading.
    await fireEvent.scroll(scrollView, {
      nativeEvent: { ...scrollTo80.nativeEvent, contentOffset: { x: 0, y: 0 } },
    });
    await fireEvent(scrollView, "contentSizeChange", 400, 2000);

    expect(scrollToSpy).toHaveBeenCalledWith({ y: 1000, animated: false });
  });

  it("does not restore when opened on a deep-link anchor", async () => {
    await renderAndResize("quellen");

    expect(mockGetScrollPosition).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render } from "@testing-library/react-native";
import React from "react";
import type { Animated } from "react-native";

import HomeScreen from "#/app/(tabs)/home";
import AnimatedHeader from "#/components/animations/AnimatedHeader";
import Feed from "#/screens/Home/components/Feed";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("#/components/Icons", () => ({ SearchIcon: () => null }));
jest.mock("#/components/SvgIcons", () => ({ LogoBig: () => null }));
jest.mock("#/components/animations/AnimatedHeader", () =>
  jest.fn(({ children }: any) => children),
);
jest.mock("#/screens/Home/components/Feed", () => jest.fn(() => null));
jest.mock("#/screens/Home/fetchers/FeedFetcher", () => ({}));
jest.mock("#/hooks/useTabBarClearance", () => ({
  useTabBarClearance: () => 0,
}));
jest.mock("#/hooks/useAppColorScheme", () => ({
  useAppColorScheme: () => "light",
}));

const lastProps = (component: unknown) => {
  const { calls } = (component as jest.Mock).mock;
  return calls.at(-1)[0] as Record<string, any>;
};

describe("HomeScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("expands the header again when the feed resets its scroll position", async () => {
    await render(<HomeScreen />);
    const scrollOffsetY = lastProps(AnimatedHeader)
      .scrollOffsetY as Animated.Value;
    // Scrolled down far enough that the header is collapsed.
    act(() => scrollOffsetY.setValue(150));

    act(() => lastProps(Feed).onScrollReset());

    expect((scrollOffsetY as any).__getValue()).toBe(0);
  });
});

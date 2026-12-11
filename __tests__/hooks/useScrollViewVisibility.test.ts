import { describe, expect, it, jest } from "@jest/globals";
import { renderHook } from "@testing-library/react-native";

import {
  isPostVisible,
  subscribeToVisiblePosts,
} from "#/helpers/feedVisibility";
import { useScrollViewVisibility } from "#/hooks/useScrollViewVisibility";

const setup = async () => {
  const { result, unmount } = await renderHook(() => useScrollViewVisibility());
  const visibility = result.current;
  // Viewport 0–500; items start 100 below the content top.
  visibility.onViewportLayout(500);
  visibility.onContainerLayout(100);
  visibility.onItemLayout("a", { y: 0, height: 300 }); // 100–400
  visibility.onItemLayout("b", { y: 320, height: 300 }); // 420–720
  visibility.onItemLayout("c", { y: 640, height: 300 }); // 740–1040
  return { visibility, unmount };
};

describe("useScrollViewVisibility", () => {
  it("publishes the posts that overlap the viewport", async () => {
    const { unmount } = await setup();

    expect(isPostVisible("a")).toBe(true);
    expect(isPostVisible("b")).toBe(true);
    expect(isPostVisible("c")).toBe(false);
    await unmount();
  });

  it("follows the scroll position", async () => {
    const { visibility, unmount } = await setup();

    visibility.onScroll(450); // 450–950

    expect(isPostVisible("a")).toBe(false);
    expect(isPostVisible("b")).toBe(true);
    expect(isPostVisible("c")).toBe(true);
    await unmount();
  });

  it("forgets removed posts and clears everything on unmount", async () => {
    const { visibility, unmount } = await setup();

    visibility.onItemLayout("a", null);
    expect(isPostVisible("a")).toBe(false);

    await unmount();
    expect(isPostVisible("b")).toBe(false);
  });

  it("only notifies when the visible posts change", async () => {
    const { visibility, unmount } = await setup();
    const listener = jest.fn();
    const unsubscribe = subscribeToVisiblePosts(listener);

    visibility.onScroll(10);
    visibility.onScroll(20);
    expect(listener).not.toHaveBeenCalled();

    visibility.onScroll(450);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    await unmount();
  });
});

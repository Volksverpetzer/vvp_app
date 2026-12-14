import { describe, expect, it, jest } from "@jest/globals";

import {
  clearVisiblePosts,
  isPostVisible,
  publishVisiblePosts,
  subscribeToVisiblePosts,
} from "#/helpers/feedVisibility";

describe("feedVisibility", () => {
  it("knows which posts a list shows right now", () => {
    publishVisiblePosts("feedA", ["1", "2"]);
    expect(isPostVisible("1")).toBe(true);

    publishVisiblePosts("feedA", ["2"]);
    expect(isPostVisible("1")).toBe(false);
    expect(isPostVisible("2")).toBe(true);

    clearVisiblePosts("feedA");
    expect(isPostVisible("2")).toBe(false);
  });

  it("counts a post as visible while any list shows it", () => {
    publishVisiblePosts("feedA", ["1"]);
    publishVisiblePosts("feedB", ["1"]);
    clearVisiblePosts("feedA");
    expect(isPostVisible("1")).toBe(true);
    clearVisiblePosts("feedB");
  });

  it("tells subscribers about changes", () => {
    const listener = jest.fn();
    const unsubscribe = subscribeToVisiblePosts(listener);

    publishVisiblePosts("feedA", ["1"]);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    clearVisiblePosts("feedA");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

import { useCallback, useEffect, useId, useMemo, useRef } from "react";

import {
  clearVisiblePosts,
  publishVisiblePosts,
} from "#/helpers/feedVisibility";

type Span = { y: number; height: number };

export type ScrollViewVisibility = {
  /** The ScrollView's vertical content offset, from onScroll. */
  onScroll: (offsetY: number) => void;
  /** The ScrollView's own height, from its onLayout. */
  onViewportLayout: (height: number) => void;
  /** Where the items' parent starts in the scroll content, from its onLayout. */
  onContainerLayout: (y: number) => void;
  /** An item's place within that parent, or null once it is gone. */
  onItemLayout: (id: string, span: Span | null) => void;
};

/**
 * Publishes which posts of a plain ScrollView are on screen, like Feed does
 * for its FlatList, so a playing Reel pauses once it is scrolled away.
 * A post counts as visible while any part of it is in the viewport.
 */
export const useScrollViewVisibility = (): ScrollViewVisibility => {
  const listKey = useId();
  const offset = useRef(0);
  const viewport = useRef(0);
  const containerY = useRef(0);
  const items = useRef(new Map<string, Span>());
  const published = useRef<string | undefined>(undefined);

  const update = useCallback(() => {
    if (viewport.current <= 0) return;
    const top = offset.current;
    const bottom = top + viewport.current;
    const ids: string[] = [];
    for (const [id, { y, height }] of items.current) {
      const start = containerY.current + y;
      if (start < bottom && start + height > top) ids.push(id);
    }
    // Scroll events come every frame: only tell the players about changes.
    const key = ids.join("\n");
    if (key === published.current) return;
    published.current = key;
    publishVisiblePosts(listKey, ids);
  }, [listKey]);

  useEffect(() => () => clearVisiblePosts(listKey), [listKey]);

  return useMemo(
    () => ({
      onScroll: (offsetY) => {
        offset.current = offsetY;
        update();
      },
      onViewportLayout: (height) => {
        viewport.current = height;
        update();
      },
      onContainerLayout: (y) => {
        containerY.current = y;
        update();
      },
      onItemLayout: (id, span) => {
        if (span) items.current.set(id, span);
        else items.current.delete(id);
        update();
      },
    }),
    [update],
  );
};

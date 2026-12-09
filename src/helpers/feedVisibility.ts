/**
 * Which posts the feed lists show on screen right now. The feed's own
 * `inView` only ever turns true (it drives lazy loading), so a playing Reel
 * uses this to pause once it is scrolled away.
 *
 * Each list publishes under its own key; a post counts as visible while any
 * list shows it.
 */
const visibleByList = new Map<string, Set<string>>();
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of listeners) listener();
};

export const publishVisiblePosts = (listKey: string, ids: string[]) => {
  visibleByList.set(listKey, new Set(ids));
  notify();
};

export const clearVisiblePosts = (listKey: string) => {
  if (visibleByList.delete(listKey)) notify();
};

export const isPostVisible = (id: string): boolean => {
  for (const ids of visibleByList.values()) if (ids.has(id)) return true;
  return false;
};

export const subscribeToVisiblePosts = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

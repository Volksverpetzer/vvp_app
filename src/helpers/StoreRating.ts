import type * as ExpoStoreReview from "expo-store-review";
import { Platform } from "react-native";

import Config from "#/constants/Config";
import BaseStore from "#/helpers/Storage";
import StatisticsStore from "#/helpers/Stores/StatisticsStore";
import { registerEvent } from "#/helpers/network/Analytics";
import { DAY_IN_MS } from "#/helpers/utils/time";

/**
 * Asks engaged readers for a store rating with the native in-app review
 * sheet (Play In-App Review on Android, SKStoreReviewController on iOS).
 * Ratings and their count are a major ranking signal in both stores.
 *
 * The request is made when a reader leaves an article they read to the end:
 * a positive moment that doesn't interrupt reading. Only readers who came
 * back to the app a few times and read several articles are asked, and at
 * most once per REQUEST_INTERVAL_MS. The stores add their own quotas on top
 * (iOS: 3 times a year), so a request does not always show the sheet, and
 * the app is never told whether it did or what the rating was.
 */

/** Articles the reader must have opened before being asked. */
export const MIN_ARTICLES_READ = 5;
/** App launches the reader must have had before being asked. */
export const MIN_APP_OPENS = 3;
/** Minimum time between two requests. */
export const REQUEST_INTERVAL_MS = 120 * DAY_IN_MS;
/** Lets the navigation back to the feed finish before the sheet opens. */
export const REQUEST_DELAY_MS = 1000;

const LAST_REQUEST_KEY = "storeReviewLastRequested";

let cachedStoreReview: typeof ExpoStoreReview | null | undefined;
// One check at a time, so leaving two articles quickly can't ask twice
let pending = false;
/**
 * How many article screens are focused right now (0 or 1 in practice).
 * Article screens report focus and blur, so a request that comes due while
 * an article is in front — a new one, or one resumed from the back stack —
 * is dropped instead of covering it.
 */
let focusedArticles = 0;

const getStoreReview = (): typeof ExpoStoreReview | null => {
  // F-Droid builds exclude the module: Play In-App Review is proprietary
  if (Config.isFoss || Platform.OS === "web") return null;
  if (cachedStoreReview !== undefined) return cachedStoreReview;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedStoreReview = require("expo-store-review");
  } catch {
    cachedStoreReview = null;
  }
  return cachedStoreReview;
};

const isEligible = async (now: number): Promise<boolean> => {
  const lastRequest = Number(await BaseStore.getItem(LAST_REQUEST_KEY));
  if (lastRequest && now - lastRequest < REQUEST_INTERVAL_MS) return false;

  const [articlesRead, appOpened] = await Promise.all([
    StatisticsStore.getStatistics(StatisticsStore.keys.articlesRead),
    StatisticsStore.getStatistics(StatisticsStore.keys.appOpened),
  ]);
  return (
    articlesRead.count >= MIN_ARTICLES_READ && appOpened.count >= MIN_APP_OPENS
  );
};

const StoreRating = {
  /**
   * Requests the in-app review sheet if the reader qualifies. Call it when
   * the reader leaves an article they read to the end. Never throws.
   */
  async maybeRequest(): Promise<void> {
    const StoreReview = getStoreReview();
    if (!StoreReview || pending) return;
    pending = true;
    try {
      const now = Date.now();
      if (!(await isEligible(now))) return;
      if (!(await StoreReview.hasAction())) return;

      await new Promise((resolve) => setTimeout(resolve, REQUEST_DELAY_MS));
      // An article is in front by now: don't cover it, and keep the cooldown
      // unused so a later article can still ask
      if (focusedArticles > 0) return;
      // Nothing is awaited between the check and the request, so the reader
      // can't open an article in between. The cooldown is stored even if the
      // request fails, so a failing store isn't asked again right away.
      const stored = BaseStore.setItem(LAST_REQUEST_KEY, String(now));
      await StoreReview.requestReview();
      await stored;
      void registerEvent(Config.wpUrl, "Rating Requested");
    } catch (error) {
      console.error("Store rating request failed:", error);
    } finally {
      pending = false;
    }
  },

  /**
   * Reports that an article screen gained (true) or lost (false) focus. Call
   * it from the article screen's focus effect.
   */
  setArticleFocused(focused: boolean): void {
    focusedArticles = Math.max(0, focusedArticles + (focused ? 1 : -1));
  },
};

/** Test-only: forget the cached module, any pending check and focus. */
export const resetStoreRatingForTests = (): void => {
  cachedStoreReview = undefined;
  pending = false;
  focusedArticles = 0;
};

export default StoreRating;

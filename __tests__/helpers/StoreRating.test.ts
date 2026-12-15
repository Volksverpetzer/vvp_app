import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import * as StoreReview from "expo-store-review";

import Config from "#/constants/Config";
import BaseStore from "#/helpers/Storage";
import StoreRating, {
  MIN_APP_OPENS,
  MIN_ARTICLES_READ,
  REQUEST_DELAY_MS,
  REQUEST_INTERVAL_MS,
  resetStoreRatingForTests,
} from "#/helpers/StoreRating";
import StatisticsStore from "#/helpers/Stores/StatisticsStore";
import { registerEvent } from "#/helpers/network/Analytics";

jest.mock("expo-store-review", () => ({
  hasAction: jest.fn(),
  requestReview: jest.fn(),
}));

jest.mock("#/helpers/Storage", () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));

jest.mock("#/helpers/Stores/StatisticsStore", () => ({
  __esModule: true,
  default: {
    getStatistics: jest.fn(),
    keys: { articlesRead: "articlesRead", appOpened: "appOpened" },
  },
}));

jest.mock("#/helpers/network/Analytics", () => ({
  registerEvent: jest.fn(),
}));

const mockedStoreReview = jest.mocked(StoreReview);
const mockedStorage = jest.mocked(BaseStore);
const mockedStats = jest.mocked(StatisticsStore);

const NOW = new Date("2026-12-15T12:00:00Z").getTime();

const setCounts = (articlesRead: number, appOpened: number) => {
  mockedStats.getStatistics.mockImplementation((key) =>
    Promise.resolve({
      count: key === "articlesRead" ? articlesRead : appOpened,
      streak: 0,
      lastDate: 0,
    }),
  );
};

/** Runs maybeRequest through its delay. */
const run = async () => {
  const promise = StoreRating.maybeRequest();
  await jest.advanceTimersByTimeAsync(REQUEST_DELAY_MS);
  await promise;
};

describe("StoreRating.maybeRequest", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: NOW });
    resetStoreRatingForTests();
    Config.isFoss = false;
    mockedStoreReview.hasAction.mockResolvedValue(true);
    mockedStoreReview.requestReview.mockResolvedValue(undefined);
    mockedStorage.getItem.mockResolvedValue(undefined);
    setCounts(MIN_ARTICLES_READ, MIN_APP_OPENS);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("requests a review from an engaged reader and records it", async () => {
    await run();

    expect(mockedStoreReview.requestReview).toHaveBeenCalledTimes(1);
    expect(mockedStorage.setItem).toHaveBeenCalledWith(
      "storeReviewLastRequested",
      String(NOW),
    );
    expect(registerEvent).toHaveBeenCalledWith(
      Config.wpUrl,
      "Rating Requested",
    );
  });

  it.each([
    ["too few articles read", MIN_ARTICLES_READ - 1, MIN_APP_OPENS],
    ["too few app opens", MIN_ARTICLES_READ, MIN_APP_OPENS - 1],
  ])("skips readers with %s", async (_label, articles, opens) => {
    setCounts(articles, opens);
    await run();
    expect(mockedStoreReview.requestReview).not.toHaveBeenCalled();
  });

  it("waits REQUEST_INTERVAL_MS between requests", async () => {
    mockedStorage.getItem.mockResolvedValue(
      String(NOW - REQUEST_INTERVAL_MS + 1),
    );
    await run();
    expect(mockedStoreReview.requestReview).not.toHaveBeenCalled();

    mockedStorage.getItem.mockResolvedValue(String(NOW - REQUEST_INTERVAL_MS));
    await run();
    expect(mockedStoreReview.requestReview).toHaveBeenCalledTimes(1);
  });

  it("skips when the store can't show the review sheet", async () => {
    mockedStoreReview.hasAction.mockResolvedValue(false);
    await run();
    expect(mockedStoreReview.requestReview).not.toHaveBeenCalled();
  });

  it("never asks in FOSS builds", async () => {
    Config.isFoss = true;
    await run();
    expect(mockedStoreReview.hasAction).not.toHaveBeenCalled();
    expect(mockedStoreReview.requestReview).not.toHaveBeenCalled();
  });

  it("asks only once when two articles are left in quick succession", async () => {
    const first = StoreRating.maybeRequest();
    const second = StoreRating.maybeRequest();
    await jest.advanceTimersByTimeAsync(REQUEST_DELAY_MS);
    await Promise.all([first, second]);
    expect(mockedStoreReview.requestReview).toHaveBeenCalledTimes(1);
  });

  it("cancels a waiting request when another article opens", async () => {
    const promise = StoreRating.maybeRequest();
    await jest.advanceTimersByTimeAsync(REQUEST_DELAY_MS / 2);
    StoreRating.cancelPending();
    await jest.advanceTimersByTimeAsync(REQUEST_DELAY_MS);
    await promise;
    expect(mockedStoreReview.requestReview).not.toHaveBeenCalled();
    expect(mockedStorage.setItem).not.toHaveBeenCalled();

    // The next article left can still ask
    await run();
    expect(mockedStoreReview.requestReview).toHaveBeenCalledTimes(1);
  });

  it("swallows errors from the store", async () => {
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mockedStoreReview.requestReview.mockRejectedValue(new Error("boom"));
    await expect(run()).resolves.toBeUndefined();
    expect(registerEvent).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

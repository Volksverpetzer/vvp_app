import { useEffect, useState } from "react";

import Config from "#/constants/Config";
import type { HttpsUrl, ShareableType } from "#/types";

/**
 * Sums an engagement metric (favorites, shares, …) across a list of shareable
 * URLs. Shared by FavCounter and ShareCounter, which otherwise duplicated the
 * same fetch-and-sum loop and `Config.enableEngagement` gate.
 *
 * @param shareable The items whose counts should be summed
 * @param fetcher Engagement getter for a single URL (e.g. getFavs, getShares)
 * @param enabled Skip fetching when false (e.g. ShareCounter's hidden count)
 */
export const useEngagementCount = (
  shareable: ShareableType[],
  fetcher: (url?: HttpsUrl) => Promise<number | undefined>,
  enabled = true,
) => {
  const [count, setCount] = useState(0);

  // Callers pass a new array on every render, and the article header renders
  // four times a second while its audio plays. Depend on the URLs themselves,
  // or each of those renders sends another request.
  const urlsKey = JSON.stringify(shareable.map((item) => item.url));

  useEffect(() => {
    if (!Config.enableEngagement || !enabled) return;
    let isCancelled = false;
    const loadCount = async () => {
      let total = 0;
      for (const url of JSON.parse(urlsKey) as HttpsUrl[]) {
        total += (await fetcher(url)) ?? 0;
        if (isCancelled) return;
      }
      setCount(total);
    };
    void loadCount();
    return () => {
      isCancelled = true;
    };
  }, [urlsKey, fetcher, enabled]);

  return count;
};

export default useEngagementCount;

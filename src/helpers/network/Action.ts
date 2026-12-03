import Config from "#/constants/Config";
import { getApiUrl } from "#/helpers/apiUrl";
import { createClient, get } from "#/helpers/utils/networking";

const client = createClient(getApiUrl);

/**
 * What the region map and ranking count: article views or shares, per
 * 100,000 inhabitants over the last 7 days (`?metric=` on the server).
 */
export type RegionMetric = "views" | "shares";

/**
 * Fetches the per-state values for `metric` from the counter API as CSV
 */
const getRegions = async (metric: RegionMetric): Promise<string> => {
  if (!Config.enableActions) {
    return "";
  }

  try {
    return await get<string>(client, "/proxy/regions", {
      responseType: "text",
      params: { metric },
    });
  } catch (error) {
    console.error("getRegions error:", error);
    return "";
  }
};

export { getRegions };

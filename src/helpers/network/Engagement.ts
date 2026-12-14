import * as Linking from "expo-linking";

import Config from "#/constants/Config";
import { parsePath } from "#/helpers/Linking";
import { getApiUrl } from "#/helpers/apiUrl";
import { registerEvent } from "#/helpers/network/Analytics";
import { resolveAnalyticsSite } from "#/helpers/utils/analyticsSite";
import { upgradeToHttps } from "#/helpers/utils/httpsUrl";
import { createClient, get } from "#/helpers/utils/networking";
import type { HttpsUrl } from "#/types";

const { wpUrl } = Config;
const client = createClient(getApiUrl);

/**
 * Builds the `?site=` query string that tells the proxy which Plausible site
 * to query, derived from the resource's host (e.g. volksverpetzer.de vs
 * pruefpunkt.org). Without it the backend defaults to the primary site.
 */
const siteQuery = (permalink?: HttpsUrl): string =>
  `?site=${encodeURIComponent(resolveAnalyticsSite(permalink ?? wpUrl))}`;

/**
 * Path of a resource as Plausible records it, i.e. exactly the path of the URL
 * the event was reported for — including whether it ends in a slash.
 *
 * `parsePath` deliberately forces a trailing slash (it normalizes WordPress
 * canonical-redirect variants for the in-app WebView), but Plausible stores
 * `event:page` verbatim: a share of ".../25-folge-24" is recorded under
 * "/25-folge-24", so querying "/25-folge-24/" matches nothing. Since the same
 * permalink feeds both registerEvent and this lookup, preserving the URL's own
 * shape keeps write and read consistent for any URL. WordPress permalinks
 * already end in a slash, so article counts are unaffected.
 */
const analyticsPath = (url: string): string =>
  (Linking.parse(url).path ?? "").replace(/^\/+/, "");

/**
 * The counts below come from Plausible through the backend proxy. Without
 * analytics (e.g. Mimikama) there is no Plausible site to read them from and
 * the proxy rejects the request, so skip it instead of logging an error per
 * counter.
 */
const hasCounts = (): boolean => Config.enableAnalytics;

/**
 * Returns the page views for the current permalink
 * @param permalink - Link of the current Resource, defaults to Config.wpUrl if not provided
 * @returns Promise<number> - Number of views
 */
const getViews = async (permalink?: HttpsUrl): Promise<number> => {
  if (!hasCounts()) return 0;
  const endpoint =
    "/proxy/stats/" + parsePath(permalink ?? wpUrl) + siteQuery(permalink);
  try {
    const data = await get<{ pageviews: number }>(client, endpoint);
    return data.pageviews;
  } catch (error) {
    console.error(error);
    return 0;
  }
};

/**
 * Returns the number of shares for the given permalink
 * @param permalink - Link of the current Resource, defaults to Config.wpUrl if not provided
 * @returns Promise<number> - Number of shares
 */
const getShares = async (permalink?: HttpsUrl): Promise<number> => {
  if (!hasCounts()) return 0;
  try {
    const data = await get<{ events: number }>(
      client,
      // Uses analyticsPath (not parsePath): the shares route preserves the
      // path it's given, so a slash-less permalink is queried as recorded.
      `/proxy/shares/${analyticsPath(permalink ?? wpUrl)}${siteQuery(permalink)}`,
    );
    return data.events;
  } catch (error) {
    console.error("getShares error:", error);
    return 0;
  }
};

/**
 * Returns the number of favorites for the given permalink
 * @param permalink - Link of the current Resource, defaults to Config.wpUrl if not provided
 * @returns Promise<number> - Number of favorites
 */
const getFavs = async (permalink?: HttpsUrl): Promise<number> => {
  if (!hasCounts()) return 0;
  try {
    const data = await get<{ events: number }>(
      client,
      `/proxy/favs/${parsePath(permalink ?? wpUrl)}${siteQuery(permalink)}`,
    );
    return data.events;
  } catch (error) {
    console.error("getFavs error:", error);
    return 0;
  }
};

/**
 * Returns an array of links and their visitors for the given permalink
 * @param permalink - Link of the current Resource, defaults to Config.wpUrl if not provided
 * @returns Promise<Array<{ url: string, visitors: number }>> - Array of links and their visitors
 */
const getLinks = async (
  permalink?: HttpsUrl,
): Promise<{ url: HttpsUrl; visitors: number }[]> => {
  if (!hasCounts()) return [];
  try {
    const data = await get<{ links: { url: unknown; visitors: number }[] }>(
      client,
      `/proxy/links/${parsePath(permalink ?? wpUrl)}${siteQuery(permalink)}`,
    );
    // The URLs are outbound clicks recorded by Plausible, so http:// ones
    // occur; upgrade them, as the article renderer does, and drop the rest.
    // A non-https URL saved as a source would break the backup import.
    if (!Array.isArray(data?.links)) return [];
    return data.links.flatMap((link) => {
      const url = upgradeToHttps(link?.url);
      return url ? [{ ...link, url }] : [];
    });
  } catch (error) {
    console.error("getLinks error:", error);
    return [];
  }
};

/**
 * Sends a page view to Plausible Analytics
 * @param permalink - Link of the current Resource
 * @returns Promise<unknown> - Response data
 */
const registerViews = (permalink: string): Promise<unknown> => {
  if (!Config.enableEngagement) {
    return Promise.resolve(undefined);
  }

  return registerEvent(permalink, "pageview");
};

/**
 * Register Favorite
 * @param permalink - Link of the current Resource
 * @returns Promise<unknown> - Response data
 */
const registerFav = (permalink: string): Promise<unknown> => {
  if (!Config.enableEngagement) {
    return Promise.resolve(undefined);
  }

  return registerEvent(permalink, "favorite");
};

export { getViews, getShares, getFavs, getLinks, registerFav, registerViews };

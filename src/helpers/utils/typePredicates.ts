import { upgradeToHttps } from "#/helpers/utils/httpsUrl";
import {
  FAV_TYPE_ARTICLE,
  FAV_TYPE_INSTA,
  FAV_TYPE_PODCAST,
  type StoredFav,
  type StoredFavs,
  type StoredSource,
  type StoredSources,
} from "#/types";

export const isObjectRecord = (
  value: unknown,
): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const hasStringProperty = <TKey extends string>(
  value: unknown,
  key: TKey,
): value is Record<string, unknown> & Record<TKey, string> =>
  isObjectRecord(value) && typeof value[key] === "string";

export const hasUri = (value: unknown) => hasStringProperty(value, "uri");

export const hasCreatedAt = (value: unknown) =>
  hasStringProperty(value, "created_at");

export const hasText = (value: unknown) => hasStringProperty(value, "text");

export const isValidStoredFav = (v: unknown): v is StoredFav =>
  isObjectRecord(v) &&
  (v.contentType === FAV_TYPE_ARTICLE ||
    v.contentType === FAV_TYPE_INSTA ||
    v.contentType === FAV_TYPE_PODCAST);

export const isValidStoredSource = (v: unknown): v is StoredSource =>
  isObjectRecord(v) &&
  typeof v.slug === "string" &&
  (v.date === undefined || typeof v.date === "string") &&
  (v.text === undefined || typeof v.text === "string");

export const isValidFavorites = (v: unknown): v is StoredFavs =>
  isObjectRecord(v) && Object.values(v).every(isValidStoredFav);

export type SanitizedSources = {
  /** The usable entries, every key an https URL. */
  sources: StoredSources;
  /** How many entries were dropped because they couldn't be used. */
  skipped: number;
};

/**
 * Picks the usable entries out of a sources map read from a backup file, so
 * one bad entry doesn't cost the user the rest of their data. `http://` keys
 * are upgraded to https, as the app does when it saves a source; entries with
 * any other key or an invalid value are skipped. If an upgraded key is already
 * present as https, the https entry is kept.
 * @returns undefined when `v` isn't a sources map at all.
 */
export const sanitizeSources = (v: unknown): SanitizedSources | undefined => {
  if (!isObjectRecord(v)) return undefined;
  const sources: StoredSources = {};
  let skipped = 0;
  for (const [key, value] of Object.entries(v)) {
    const url = upgradeToHttps(key);
    if (!url || !isValidStoredSource(value)) {
      skipped++;
      continue;
    }
    if (sources[url] !== undefined) {
      // http:// and https:// variants of the same URL: keep the https one.
      if (key === url) sources[url] = value;
      skipped++;
      continue;
    }
    sources[url] = value;
  }
  return { sources, skipped };
};

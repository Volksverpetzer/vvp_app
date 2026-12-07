import { toWebUrl } from "#/helpers/utils/httpsUrl";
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
  /** The usable entries, every key an http(s) URL. */
  sources: StoredSources;
  /** How many entries were dropped because they couldn't be used. */
  skipped: number;
};

/**
 * Picks the usable entries out of a sources map read from a backup file, so
 * one bad entry doesn't cost the user the rest of their data. http:// keys,
 * which older app versions saved, are kept as they are; entries with any other
 * key or an invalid value are skipped.
 * @returns undefined when `v` isn't a sources map at all.
 */
export const sanitizeSources = (v: unknown): SanitizedSources | undefined => {
  if (!isObjectRecord(v)) return undefined;
  const sources: StoredSources = {};
  let skipped = 0;
  for (const [key, value] of Object.entries(v)) {
    const url = toWebUrl(key);
    // A key that only differs in the scheme's case (HTTPS:// vs https://)
    // is the same URL; the first one in the file is kept.
    if (!url || !isValidStoredSource(value) || sources[url] !== undefined) {
      skipped++;
      continue;
    }
    sources[url] = value;
  }
  return { sources, skipped };
};

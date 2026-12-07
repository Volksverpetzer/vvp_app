import type { HttpsUrl } from "#/types";

/**
 * Returns `url` as an https URL, or undefined when it isn't an http(s) URL.
 * `http://` is upgraded to `https://` (schemes are case-insensitive); the rest
 * of the URL is kept as it is, so an https URL comes back unchanged and still
 * matches the key it was stored under.
 */
export const upgradeToHttps = (url: unknown): HttpsUrl | undefined => {
  if (typeof url !== "string") return undefined;
  const match = /^https?:\/\/(.+)$/is.exec(url);
  return match ? `https://${match[1]}` : undefined;
};

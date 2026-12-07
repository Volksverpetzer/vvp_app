import type { HttpUrl, HttpsUrl } from "#/types";

/**
 * Matches an http(s) URL with a host: the scheme (case-insensitive), then an
 * authority that isn't empty and doesn't start a path, query or fragment.
 */
const WEB_URL = /^(https?):\/\/([^/?#\s]+[^\s]*)$/i;

/**
 * Returns `url` if it is an http(s) URL with a host, or undefined. Only the
 * scheme is lowercased; the rest of the URL is kept as it is, so a stored URL
 * comes back unchanged and still matches the key it was saved under.
 */
export const toWebUrl = (url: unknown): HttpsUrl | HttpUrl | undefined => {
  if (typeof url !== "string") return undefined;
  const match = WEB_URL.exec(url);
  if (!match) return undefined;
  return match[1].toLowerCase() === "https"
    ? `https://${match[2]}`
    : `http://${match[2]}`;
};

/**
 * Returns `url` as an https URL, or undefined when it isn't an http(s) URL
 * with a host. `http://` is upgraded to `https://`; the rest of the URL is
 * kept as it is.
 */
export const upgradeToHttps = (url: unknown): HttpsUrl | undefined => {
  const webUrl = toWebUrl(url);
  return webUrl ? `https://${webUrl.replace(/^https?:\/\//, "")}` : undefined;
};

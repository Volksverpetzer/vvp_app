import type { HttpUrl, HttpsUrl } from "#/types";

/**
 * Splits an http(s) URL into its scheme (case-insensitive), its authority (up
 * to the first `/`, `?` or `#`) and the rest. `https:///path` doesn't match:
 * its authority would be empty.
 */
const WEB_URL = /^(https?):\/\/([^/?#\s]+)([/?#]\S*)?$/i;

/**
 * Matches a usable authority: optional `user[:password]@`, then a host (a
 * name or a bracketed IPv6 address) and an optional numeric port. Rejects
 * e.g. `:443` (no host), `user@` (no host after the userinfo) and `foo:bad`.
 */
const AUTHORITY = /^(?:[^@]+@)?(?:\[[0-9a-f:.]+\]|[^@:[\]]+)(?::(\d{1,5}))?$/i;

const isValidAuthority = (authority: string): boolean => {
  const match = AUTHORITY.exec(authority);
  return (
    match !== null && (match[1] === undefined || Number(match[1]) <= 65535)
  );
};

/**
 * Returns `url` if it is an http(s) URL with a valid host (and port, if any),
 * or undefined. Only the scheme is lowercased; the rest of the URL is kept as
 * it is, so a stored URL comes back unchanged and still matches the key it was
 * saved under.
 */
export const toWebUrl = (url: unknown): HttpsUrl | HttpUrl | undefined => {
  if (typeof url !== "string") return undefined;
  const match = WEB_URL.exec(url);
  if (!match || !isValidAuthority(match[2])) return undefined;
  const rest = `${match[2]}${match[3] ?? ""}`;
  return match[1].toLowerCase() === "https"
    ? `https://${rest}`
    : `http://${rest}`;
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

import * as Linking from "expo-linking";

import Config from "#/constants/Config";
import Statistics from "#/helpers/Statistics";
import SourcesStore from "#/helpers/Stores/SourcesStore";
import { getInternalWpHosts } from "#/helpers/utils/feeds";
import { normalizeHost } from "#/helpers/utils/host";
import { isHttpsUrl } from "#/helpers/utils/networking";
import type { HttpsUrl } from "#/types";

/** `type` of the message the page posts when a source link is tapped. */
export const SOURCE_CLICK_MESSAGE = "vvp:source-click";

/**
 * Reports taps on links in an article's text to the app, so sources tapped in
 * the full-page WebView land in "Meine Quellen" like they do in the native
 * article renderer (see Body.tsx).
 *
 * The WebView shows the whole page, so the script only reports a link that is
 * - on a single post (WordPress' standard `single-post` body class), so pages
 *   like the Impressum don't count,
 * - inside the post text (`.entry-content` on Mimikama's Kadence theme,
 *   `.et_pb_post_content` on Volksverpetzer's Divi theme), so the header,
 *   menus and footer don't count,
 * - not inside an `aside`, `nav`, `dialog` or a share widget, which the
 *   Mimikama theme places inside the post text for donation banners
 *   (`aside.mk2027-*`), the WhatsApp CTA (`aside.mk-wa`) and share buttons
 *   (`.shariff`, `.mkfb-widget`).
 *
 * Runs before the page's own scripts (injectedJavaScriptBeforeContentLoaded)
 * and listens in the capture phase, so a page script that stops the click
 * from propagating can't hide it. It only observes: navigation still goes
 * through onShouldStartLoadWithRequest as before.
 */
export const SOURCE_CLICK_SCRIPT = `
  (function () {
    var CONTENT = ".entry-content, .et_pb_post_content";
    var EXCLUDED = 'aside, nav, dialog, .shariff, [class*="share"]';
    document.addEventListener(
      "click",
      function (event) {
        try {
          var target = event.target;
          var link = target && target.closest && target.closest("a[href]");
          if (!link) return;
          if (!document.body || !document.body.classList.contains("single-post")) return;
          if (!link.closest(CONTENT) || link.closest(EXCLUDED)) return;
          if (!window.ReactNativeWebView) return;
          var heading = document.querySelector("h1.entry-title, h1");
          var title = (heading && heading.textContent || document.title || "").trim();
          window.ReactNativeWebView.postMessage(
            JSON.stringify({
              type: "${SOURCE_CLICK_MESSAGE}",
              href: link.href,
              pageUrl: window.location.href,
              title: title,
            })
          );
        } catch (error) {}
      },
      true
    );
  })();
  true;
`;

export interface SourceClick {
  href: HttpsUrl;
  pageUrl: HttpsUrl;
  title?: string;
}

/**
 * Parses a WebView message into a source click, or returns undefined for any
 * other message. The page is a website, so its messages are untrusted input.
 */
export const parseSourceClickMessage = (
  data: string,
): SourceClick | undefined => {
  let message: unknown;
  try {
    message = JSON.parse(data);
  } catch {
    return undefined;
  }
  if (typeof message !== "object" || message === null) return undefined;
  const { type, href, pageUrl, title } = message as Record<string, unknown>;
  if (type !== SOURCE_CLICK_MESSAGE) return undefined;
  if (typeof href !== "string" || !isHttpsUrl(href)) return undefined;
  if (typeof pageUrl !== "string" || !isHttpsUrl(pageUrl)) return undefined;
  return {
    href,
    pageUrl,
    title: typeof title === "string" && title ? title : undefined,
  };
};

/**
 * The article slug: the last segment of the page's path. Covers both flat
 * (/{slug}/) and category (/{category}/{slug}/) permalinks.
 */
const slugOf = (pageUrl: string): string | undefined =>
  (Linking.parse(pageUrl).path ?? "").split("/").findLast(Boolean);

/**
 * Saves a tapped source the same way the native renderer does: links to the
 * app's own sites are navigation, not sources, and are skipped.
 */
export const recordSourceClick = async ({
  href,
  pageUrl,
  title,
}: SourceClick): Promise<void> => {
  if (!Config.enableEngagement) return;
  const host = normalizeHost(Linking.parse(href).hostname ?? "");
  if (getInternalWpHosts(Config.wpUrl, Config.feeds?.wp).includes(host)) {
    return;
  }
  const slug = slugOf(pageUrl);
  if (!slug) return;
  await SourcesStore.onAddSource(href, slug, title);
  await Statistics.countSourceChecked();
};

import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import type {
  WebViewErrorEvent,
  WebViewHttpErrorEvent,
  WebViewMessageEvent,
} from "react-native-webview/lib/WebViewTypes";

import NavBar from "#/components/bars/NavBar";
import Colors from "#/constants/Colors";
import type { LinkHref } from "#/helpers/Linking";
import { isInAppRoute, onLinkPress, parsePath } from "#/helpers/Linking";
import { isSameHost } from "#/helpers/utils/host";
import { isHttpsUrl } from "#/helpers/utils/networking";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import {
  SOURCE_CLICK_SCRIPT,
  parseSourceClickMessage,
  recordSourceClick,
} from "#/screens/Home/components/webviewSourceTracking";

// Static — hoisted so it isn't a fresh array (and thus a changed prop) on
// every render. Unlike `source`, this specific prop doesn't itself trigger
// a reload, but it's the same footgun so it's fixed alongside it.
const ORIGIN_WHITELIST = ["*"];

// Schemes a WordPress page can link to (e.g. `Mail:` on the Impressum page)
// that the WebView itself can't load — it has no protocol handler for them
// and fails with net::ERR_UNKNOWN_URL_SCHEME. Handing off only this known
// set to the OS (rather than every non-https scheme) avoids blindly passing
// through something like an Android `intent:` URI.
const EXTERNAL_SCHEME_REGEX = /^(mailto|tel|sms|facetime|geo|maps):/i;

// onLinkPress upgrades a bare `http://` to `https://` itself (see its own
// doc comment) — an `http://` link should be routed through it like any
// https one rather than falling into the "block unrecognized scheme"
// branch below, which would otherwise make a plain http link tap do
// nothing at all.
const isWebUrl = (url: string): url is LinkHref =>
  isHttpsUrl(url) || url.startsWith("http://");

// Whether two URLs point at the same page: same host (ignoring `www.`) and
// same path. parsePath normalizes leading/trailing slashes, so a WordPress
// canonical redirect that only toggles the trailing slash still counts as
// the same page. Comparing the path alone isn't enough: on a root page (empty
// path) a link to another site's front page, e.g. https://www.instagram.com/,
// has an empty path too and would otherwise load inside the app.
const isSamePage = (a: string, b: string): boolean =>
  isSameHost(a, b) && parsePath(a) === parsePath(b);

// The in-app WebView never shows a cookie-consent UI of its own, so
// Complianz's banner script serves no purpose here — and on some pages its
// own init code crashes (an unguarded cmplz_banner.querySelector(...) call)
// when it defaults to "show" the banner for a fresh, cookie-less visitor,
// which it then "recovers" from via its own location.reload(), forever,
// since the crash means the reload never establishes any different state
// either. That crash is confirmed to live entirely inside
// complianz.min.js's own execution (its sibling inline config/helper
// scripts on the page don't reference the crashing code path), so removing
// just that one script tag before it can run avoids the crash without
// touching anything else WordPress renders on the page. Runs via
// injectedJavaScriptBeforeContentLoaded (before any of the page's own
// scripts execute) so it's in place before the deferred complianz.min.js
// tag — already present in the initial HTML, not inserted later — reaches
// its execution point at the end of parsing.
const BLOCK_COMPLIANZ_SCRIPT = `
  (function () {
    var isComplianzScript = function (node) {
      return (
        node &&
        node.tagName === "SCRIPT" &&
        typeof node.src === "string" &&
        node.src.indexOf("complianz-gdpr/cookiebanner/js/complianz") !== -1
      );
    };
    var removeComplianzScripts = function (root) {
      if (!root || !root.querySelectorAll) return;
      var scripts = root.querySelectorAll(
        'script[src*="complianz-gdpr/cookiebanner/js/complianz"]'
      );
      for (var i = 0; i < scripts.length; i++) scripts[i].remove();
    };
    removeComplianzScripts(document);
    if (window.MutationObserver) {
      new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            var node = added[j];
            if (isComplianzScript(node)) {
              node.remove();
            } else {
              // The script may arrive nested inside an added subtree (e.g.
              // via an innerHTML assignment) rather than as the added node
              // itself, so scan its descendants too.
              removeComplianzScripts(node);
            }
          }
        }
      }).observe(document, { childList: true, subtree: true });
    }
  })();
  true;
`;

const INJECTED_BEFORE_CONTENT = BLOCK_COMPLIANZ_SCRIPT + SOURCE_CLICK_SCRIPT;

const originOf = (url: string): string | undefined => {
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
};

/**
 * Toggles the trailing slash on `url`'s pathname only, preserving any query
 * string or fragment. Deep links can carry a fragment (e.g. the anchored
 * /project/10fakten/#quellen form built in [category]/[slug].tsx), and
 * naively appending/stripping "/" on the full URL string would corrupt it
 * (e.g. produce "…#quellen/" instead of "…/#quellen"). Falls back to the
 * unmodified url if it isn't a parseable absolute URL.
 */
const toggleTrailingSlash = (url: string): string => {
  try {
    const parsed = new URL(url);
    parsed.pathname = parsed.pathname.endsWith("/")
      ? parsed.pathname.replace(/\/+$/, "")
      : `${parsed.pathname}/`;
    return parsed.toString();
  } catch {
    return url;
  }
};

interface EdgelessWebviewProperties {
  /**
   * The URI to load in the WebView
   */
  uri: string;
  /**
   * Callback function when the WebView starts loading
   */
  onLoadStart?: () => void;
  /**
   * Callback function when the WebView finishes loading
   */
  onLoadEnd?: () => void;
  /**
   * Callback function when there's an error loading the WebView
   */
  onError?: (error: WebViewErrorEvent) => void;
  /**
   * Custom styles for the WebView container
   */
  style?: object;
  /**
   * Whether to show the navigation bar
   * @default true
   */
  showNavBar?: boolean;
}

/**
 * A full-screen WebView component with an optional navigation bar at the bottom.
 * The WebView takes up the full screen with the navigation bar fixed at the bottom.
 * The component handles safe area insets for proper display on devices with notches.
 */
const EdgelessWebview = ({
  uri,
  onLoadStart,
  onLoadEnd,
  onError,
  style,
  showNavBar = true,
}: EdgelessWebviewProperties) => {
  const insets = useSafeAreaInsets();
  // react-native-webview 14 defaults the extra-props generic to `undefined`,
  // which collapses the props type; `object` restores the old `{}` default.
  const webViewReference = useRef<WebView<object>>(null);
  // Whether a given WordPress path 404s or redirects on its slashless form
  // is inconsistent site-wide: some pages hard-404 without a trailing slash
  // and redirect fine with one (e.g. /stellenausschreibung-redaktion/), while
  // some Redirection-plugin shortlinks are exact-path matches that redirect
  // correctly without a slash but 404 when one is appended (e.g. /ltw-lsa).
  // Callers can't know in advance which case a given URL is, so rather than
  // guessing, retry once with the trailing slash toggled if the very first
  // request 404s.
  const hasRetriedSlash = useRef(false);
  // The URL that 404ed and triggered the slash retry: its own onLoadEnd can
  // still arrive after the retry has started, and must not count as the
  // retried page having loaded (see hasLoadedPage below).
  const retriedFromUrl = useRef<string | undefined>(undefined);
  const [effectiveUri, setEffectiveUri] = useState(uri);
  useEffect(() => {
    setEffectiveUri(uri);
    hasRetriedSlash.current = false;
    retriedFromUrl.current = undefined;
  }, [uri]);
  // Whether the page for effectiveUri has finished loading. A top-frame
  // navigation to a different path before that is a server redirect (e.g. a
  // Redirection-plugin shortlink like /ltw-lsa 301ing to /analyse/foo/), not
  // a link the user tapped. Pushing it as a new screen (like a tap) would
  // cancel this load and leave this screen behind, empty, in the back stack.
  const hasLoadedPage = useRef(false);
  useEffect(() => {
    hasLoadedPage.current = false;
  }, [effectiveUri]);
  // Full URL of the page currently shown, for attributing tapped sources to
  // their article. A message's own URL can't be used for that: on Android it
  // is only the sender's origin (react-native-webview passes the
  // WebMessageListener's sourceOrigin), without the article path.
  const loadedPageUrl = useRef(effectiveUri);
  useEffect(() => {
    loadedPageUrl.current = effectiveUri;
  }, [effectiveUri]);
  // Tapped source links reported by SOURCE_CLICK_SCRIPT go to "Meine Quellen".
  // A message only counts for the loaded page if it comes from that page's
  // origin (not e.g. an embedded third-party frame). Any other message (the
  // page is a website) is ignored.
  const handleMessage = useCallback(({ nativeEvent }: WebViewMessageEvent) => {
    const pageUrl = loadedPageUrl.current;
    const pageOrigin = originOf(pageUrl);
    if (!pageOrigin || originOf(nativeEvent.url) !== pageOrigin) return;
    const click = parseSourceClickMessage(nativeEvent.data, pageUrl);
    if (!click) return;
    recordSourceClick(click).catch((error) =>
      console.warn("Failed to save source:", error),
    );
  }, []);
  const router = useRouter();
  const colorScheme = useAppColorScheme();
  const backgroundColor = Colors[colorScheme].background;
  const navLink = isHttpsUrl(effectiveUri) ? effectiveUri : undefined;
  // react-native-webview treats a new `source` object as a signal to
  // reload, even when its `uri` value is unchanged — an inline object
  // literal here would recreate `source` (and reload the page) on every
  // re-render of this component for any reason at all (a theme change, a
  // parent re-render, anything), independent of the actual URI. On pages
  // where the site's own script crashes and reloads on its own (see
  // toggleTrailingSlash/hasRetriedSlash above for one such case), every one
  // of those unrelated re-renders was its own extra, unnecessary reload —
  // compounding rather than recovering from the underlying page issue.
  const source = useMemo(() => ({ uri: effectiveUri }), [effectiveUri]);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor },
        { paddingBottom: showNavBar ? 0 : insets.bottom },
        style,
      ]}
    >
      <WebView
        ref={webViewReference}
        source={source}
        style={[styles.webview, { backgroundColor }]}
        onLoadStart={onLoadStart}
        onLoadEnd={({ nativeEvent }) => {
          if (nativeEvent.url !== retriedFromUrl.current) {
            hasLoadedPage.current = true;
            // The final URL after redirects (e.g. www → apex).
            if (nativeEvent.url) loadedPageUrl.current = nativeEvent.url;
          }
          onLoadEnd?.();
        }}
        onError={onError}
        onHttpError={(syntheticEvent: WebViewHttpErrorEvent) => {
          // See hasRetriedSlash above. onHttpError also fires for failed
          // sub-resources (images, scripts, …), not just the top document,
          // so only react when the failing URL's path matches the page
          // we're actually trying to load.
          const { nativeEvent } = syntheticEvent;
          if (
            nativeEvent.statusCode === 404 &&
            !hasRetriedSlash.current &&
            isSamePage(nativeEvent.url, effectiveUri)
          ) {
            hasRetriedSlash.current = true;
            retriedFromUrl.current = nativeEvent.url;
            setEffectiveUri(toggleTrailingSlash(effectiveUri));
          }
        }}
        onShouldStartLoadWithRequest={({ url, isTopFrame, navigationType }) => {
          // Sub-frame requests (iframes, only reported as such on iOS —
          // Android's shouldOverrideUrlLoading only fires for the main frame
          // and always sends isTopFrame: true) load inside the page as
          // usual. Check `=== false` rather than `!isTopFrame` so a missing
          // value is treated as top frame, matching IframeRenderer's
          // shouldStartRequest.
          if (!url || isTopFrame === false) return true;
          // about:/data: URLs are used internally by the WebView itself
          // (see IframeRenderer.shouldStartRequest for the same allowance)
          // and must stay allowed rather than get swept into the "block
          // unrecognized non-https scheme" branch below.
          if (url.startsWith("about:") || url.startsWith("data:")) {
            return true;
          }
          // Allow the first load of the provided URI (see isSamePage), so a
          // trailing-slash or www redirect doesn't loop back into native
          // navigation.
          if (isWebUrl(url)) {
            if (isSamePage(url, effectiveUri)) return true;
            // See hasLoadedPage above. iOS reports a real tap as "click"
            // even mid-load; Android always reports "other", so there only
            // the load state tells the two apart.
            const isRedirect =
              !hasLoadedPage.current && navigationType !== "click";
            if (isRedirect) {
              // Replace this screen with the native route for the target;
              // a redirect leaving the app's own routes (another host, an
              // upload) just loads here instead.
              if (!isInAppRoute(url)) return true;
              onLinkPress(url, router, effectiveUri, { replace: true });
              return false;
            }
            // Route natively instead
            onLinkPress(url, router, effectiveUri);
            return false;
          }
          // Non-https schemes (e.g. a `mailto:` link on the Impressum page)
          // can't be loaded by the WebView itself — hand them to the OS.
          if (EXTERNAL_SCHEME_REGEX.test(url)) {
            Linking.openURL(url).catch((error) =>
              console.warn("Failed to open link:", url, error),
            );
          }
          return false;
        }}
        injectedJavaScriptBeforeContentLoaded={INJECTED_BEFORE_CONTENT}
        // Android doesn't reliably run the early injection above; the source
        // click listener installs itself only once (see SOURCE_CLICK_SCRIPT).
        injectedJavaScript={SOURCE_CLICK_SCRIPT}
        onMessage={handleMessage}
        allowsBackForwardNavigationGestures={true}
        startInLoadingState={true}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        sharedCookiesEnabled={true}
        decelerationRate={0.998} // Normal scroll deceleration rate
        originWhitelist={ORIGIN_WHITELIST}
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={Platform.OS !== "android"}
        allowsFullscreenVideo={true}
        pullToRefreshEnabled={true}
        bounces={true}
        scrollEnabled={true}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        overScrollMode="always"
        containerStyle={{ backgroundColor }}
      />
      {showNavBar && <NavBar link={navLink} />}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
});

export default EdgelessWebview;

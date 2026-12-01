import { act, render } from "@testing-library/react-native";

import EdgelessWebview from "#/screens/Home/components/EdgelessWebview";

jest.mock("#/constants/Config", () => ({
  __esModule: true,
  default: { wpUrl: "https://volksverpetzer.de", feeds: { wp: [] } },
}));

jest.mock("#/components/bars/NavBar", () => jest.fn(() => null));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

// The real expo-linking needs an expo-constants named export
// (ExecutionEnvironment) the project's global Jest mock doesn't provide, so
// every test touching Linking.parse in this codebase mocks it directly —
// this mirrors IframeRenderer.test.tsx's approach. parsePath (the actual
// logic under test here) stays real; only its underlying primitive is
// mocked, using the real URL API so path parsing is faithful.
jest.mock("expo-linking", () => ({
  __esModule: true,
  parse: (url: string) => {
    try {
      const parsed = new URL(url);
      return { hostname: parsed.hostname, path: parsed.pathname };
    } catch {
      return {};
    }
  },
  openURL: jest.fn().mockResolvedValue(undefined),
}));

// Keep the real parsePath (that's what's under test), but stub onLinkPress
// so native routing/analytics side effects don't run in this test.
jest.mock("#/helpers/Linking", () => {
  const actual = jest.requireActual("#/helpers/Linking");
  return {
    ...(actual as object),
    onLinkPress: jest.fn(),
  };
});

const mockRecordSourceClick = jest.fn().mockResolvedValue(undefined);
jest.mock("#/screens/Home/components/webviewSourceTracking", () => ({
  ...jest.requireActual("#/screens/Home/components/webviewSourceTracking"),
  recordSourceClick: (...args: unknown[]) => mockRecordSourceClick(...args),
}));

let mockLastWebViewProps: any = null;
jest.mock("react-native-webview", () => {
  const MockWebViewComponent = (props: any) => {
    mockLastWebViewProps = props;
    const ReactRuntime = jest.requireActual("react");
    return ReactRuntime.createElement("View", { testID: "mock-webview" });
  };
  return {
    __esModule: true,
    default: MockWebViewComponent,
    WebView: MockWebViewComponent,
  };
});

const fireLoadEnd = async (url: string) => {
  await act(async () => {
    mockLastWebViewProps.onLoadEnd({ nativeEvent: { url } });
    await Promise.resolve();
  });
};

const fireHttpError = async (url: string, statusCode: number) => {
  await act(async () => {
    mockLastWebViewProps.onHttpError({ nativeEvent: { url, statusCode } });
    await Promise.resolve();
  });
};

describe("EdgelessWebview cookies", () => {
  beforeEach(() => {
    mockLastWebViewProps = null;
  });

  it("does not send a synthetic Cookie header or inject consent cookies", async () => {
    // Regression: EdgelessWebview used to send a Cookie header (and inject
    // matching document.cookie values) claiming the visitor had already
    // consented to Complianz's cookie categories. That "consent already
    // granted on the very first request" state is a scenario Complianz's
    // own banner-restoration code doesn't handle correctly on some pages,
    // crashing and reloading indefinitely (see EdgelessWebview.tsx history).
    // No synthetic cookie state at all sidesteps that entirely.
    await render(
      <EdgelessWebview uri="https://volksverpetzer.de/impressum-volksverpetzer/" />,
    );

    expect(mockLastWebViewProps.source).toEqual({
      uri: "https://volksverpetzer.de/impressum-volksverpetzer/",
    });
  });
});

describe("EdgelessWebview Complianz blocking", () => {
  beforeEach(() => {
    mockLastWebViewProps = null;
  });

  it("injects a script before content loads that strips the complianz banner script", async () => {
    // Complianz's own banner-restoration script crashes (an unguarded
    // cmplz_banner.querySelector(...) call) and self-"recovers" via
    // location.reload() on some pages, looping forever. The in-app WebView
    // never shows the banner UI anyway, so the fix is to keep the script
    // from ever running rather than to work around its crash.
    await render(
      <EdgelessWebview uri="https://volksverpetzer.de/impressum-volksverpetzer/" />,
    );

    expect(mockLastWebViewProps.injectedJavaScriptBeforeContentLoaded).toEqual(
      expect.stringContaining("complianz-gdpr/cookiebanner/js/complianz"),
    );
  });
});

describe("EdgelessWebview source stability", () => {
  beforeEach(() => {
    mockLastWebViewProps = null;
  });

  it("keeps the same source object reference across a re-render with an unchanged uri", async () => {
    // Regression: react-native-webview treats a *new* source object as a
    // signal to reload, even when its uri string is unchanged. An inline
    // `source={{ uri }}` literal would reload the page on every re-render
    // of this component for any reason at all — unrelated to the actual
    // URL — which on a page whose own script crashes and reloads itself
    // compounds into far more reloads than the page's own bug alone causes.
    const { rerender } = await render(
      <EdgelessWebview uri="https://volksverpetzer.de/impressum-volksverpetzer/" />,
    );
    const firstSource = mockLastWebViewProps.source;

    await act(async () => {
      // Same uri, but a prop that isn't uri changes — this must not be
      // treated as "load a new page".
      rerender(
        <EdgelessWebview
          uri="https://volksverpetzer.de/impressum-volksverpetzer/"
          showNavBar={false}
        />,
      );
      await Promise.resolve();
    });

    expect(mockLastWebViewProps.source).toBe(firstSource);
  });

  it("creates a new source object when the uri actually changes", async () => {
    const { rerender } = await render(
      <EdgelessWebview uri="https://volksverpetzer.de/impressum-volksverpetzer/" />,
    );
    const firstSource = mockLastWebViewProps.source;

    await act(async () => {
      rerender(
        <EdgelessWebview uri="https://volksverpetzer.de/another-page/" />,
      );
      await Promise.resolve();
    });

    expect(mockLastWebViewProps.source).not.toBe(firstSource);
    expect(mockLastWebViewProps.source).toEqual({
      uri: "https://volksverpetzer.de/another-page/",
    });
  });
});

describe("EdgelessWebview 404 slash retry", () => {
  beforeEach(() => {
    mockLastWebViewProps = null;
  });

  it("retries once with the trailing slash removed when the slashed URL 404s", async () => {
    // Regression: a Redirection-plugin shortlink like /ltw-lsa 301s
    // correctly without a trailing slash but 404s when one is appended.
    await render(<EdgelessWebview uri="https://volksverpetzer.de/ltw-lsa/" />);

    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/ltw-lsa/",
    );

    await fireHttpError("https://volksverpetzer.de/ltw-lsa/", 404);

    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/ltw-lsa",
    );
  });

  it("retries once with a trailing slash added when the slashless URL 404s", async () => {
    // Regression: a normal WordPress page like /stellenausschreibung-redaktion
    // hard-404s without a trailing slash (no redirect) but 200s with one.
    await render(
      <EdgelessWebview uri="https://volksverpetzer.de/stellenausschreibung-redaktion" />,
    );

    await fireHttpError(
      "https://volksverpetzer.de/stellenausschreibung-redaktion",
      404,
    );

    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/stellenausschreibung-redaktion/",
    );
  });

  it("does not retry a second time if the toggled URL also 404s", async () => {
    await render(<EdgelessWebview uri="https://volksverpetzer.de/ltw-lsa/" />);

    await fireHttpError("https://volksverpetzer.de/ltw-lsa/", 404);
    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/ltw-lsa",
    );

    await fireHttpError("https://volksverpetzer.de/ltw-lsa", 404);

    // Still the toggled (slashless) form — no further retry/toggle.
    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/ltw-lsa",
    );
  });

  it("ignores a 404 for an unrelated sub-resource on a different path", async () => {
    await render(<EdgelessWebview uri="https://volksverpetzer.de/ltw-lsa/" />);

    await fireHttpError(
      "https://volksverpetzer.de/wp-content/uploads/missing.jpg",
      404,
    );

    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/ltw-lsa/",
    );
  });

  it("ignores non-404 HTTP errors", async () => {
    await render(<EdgelessWebview uri="https://volksverpetzer.de/ltw-lsa/" />);

    await fireHttpError("https://volksverpetzer.de/ltw-lsa/", 500);

    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/ltw-lsa/",
    );
  });

  it("resets retry state when the uri prop changes to a new page", async () => {
    const { rerender } = await render(
      <EdgelessWebview uri="https://volksverpetzer.de/ltw-lsa/" />,
    );

    await fireHttpError("https://volksverpetzer.de/ltw-lsa/", 404);
    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/ltw-lsa",
    );

    await act(async () => {
      rerender(
        <EdgelessWebview uri="https://volksverpetzer.de/another-shortlink/" />,
      );
      await Promise.resolve();
    });
    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/another-shortlink/",
    );

    await fireHttpError("https://volksverpetzer.de/another-shortlink/", 404);
    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/another-shortlink",
    );
  });

  it("toggles the slash on the pathname only, preserving a URL fragment", async () => {
    // Regression: anchored deep links (e.g. /project/10fakten/#quellen, built
    // in [category]/[slug].tsx) must not have "/" appended after the
    // fragment — that would produce an invalid "#quellen/" URL that never
    // matches the intended path.
    const uri = "https://volksverpetzer.de/project/10fakten/#quellen";
    await render(<EdgelessWebview uri={uri} />);

    await fireHttpError(uri, 404);

    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/project/10fakten#quellen",
    );
  });

  it("toggles the slash on the pathname only, preserving a query string", async () => {
    const uri = "https://volksverpetzer.de/ltw-lsa?utm_source=app_share";
    await render(<EdgelessWebview uri={uri} />);

    await fireHttpError(uri, 404);

    expect(mockLastWebViewProps.source.uri).toBe(
      "https://volksverpetzer.de/ltw-lsa/?utm_source=app_share",
    );
  });
});

describe("EdgelessWebview external schemes", () => {
  beforeEach(() => {
    mockLastWebViewProps = null;
    jest.clearAllMocks();
  });

  it("hands a mailto: link off to the OS instead of letting the WebView load it", async () => {
    // Regression (Impressum "Mail:" link, GH #525): the WebView has no
    // protocol handler for mailto: and fails with
    // net::ERR_UNKNOWN_URL_SCHEME if it tries to load it itself.
    const expoLinking = jest.requireMock("expo-linking");
    await render(
      <EdgelessWebview uri="https://volksverpetzer.de/impressum-volksverpetzer/" />,
    );

    const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: "mailto:redaktion@volksverpetzer.de",
      isTopFrame: true,
    });

    expect(result).toBe(false);
    expect(expoLinking.openURL).toHaveBeenCalledWith(
      "mailto:redaktion@volksverpetzer.de",
    );
  });

  it("still hands off a mailto: link when isTopFrame is undefined", async () => {
    // A missing isTopFrame must count as top frame: a `!isTopFrame` check
    // would treat it like `isTopFrame: false` and let the request fall
    // through to the WebView's own (failing) loader instead of reaching the
    // mailto hand-off.
    const expoLinking = jest.requireMock("expo-linking");
    await render(
      <EdgelessWebview uri="https://volksverpetzer.de/impressum-volksverpetzer/" />,
    );

    const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: "mailto:redaktion@volksverpetzer.de",
      isTopFrame: undefined,
    });

    expect(result).toBe(false);
    expect(expoLinking.openURL).toHaveBeenCalledWith(
      "mailto:redaktion@volksverpetzer.de",
    );
  });

  it("does not hand off an unrecognized non-https scheme", async () => {
    const expoLinking = jest.requireMock("expo-linking");
    await render(
      <EdgelessWebview uri="https://volksverpetzer.de/impressum-volksverpetzer/" />,
    );

    const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: "intent://example",
      isTopFrame: true,
    });

    expect(result).toBe(false);
    expect(expoLinking.openURL).not.toHaveBeenCalled();
  });

  it("routes a plain http:// link through onLinkPress instead of blocking it", async () => {
    // Regression (Copilot review + adversarial review on #569): a link on a
    // WordPress page still using a plain http:// scheme (e.g. an old legal
    // citation) matched neither isHttpsUrl nor EXTERNAL_SCHEME_REGEX, so it
    // silently fell into the "block unrecognized scheme" branch — the tap
    // did nothing at all, with no error and no OS hand-off. onLinkPress
    // already upgrades http:// to https:// itself (see its own doc
    // comment, for Android cleartext-traffic reasons), so it should still
    // be the one routing this link.
    const linkingHelpers = jest.requireMock("#/helpers/Linking");
    await render(
      <EdgelessWebview uri="https://volksverpetzer.de/impressum-volksverpetzer/" />,
    );
    await fireLoadEnd("https://volksverpetzer.de/impressum-volksverpetzer/");

    const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: "http://volksverpetzer.de/other-page/",
      isTopFrame: true,
    });

    expect(result).toBe(false);
    expect(linkingHelpers.onLinkPress).toHaveBeenCalledWith(
      "http://volksverpetzer.de/other-page/",
      expect.anything(),
      "https://volksverpetzer.de/impressum-volksverpetzer/",
    );
  });

  it.each(["about:blank", "data:text/html,<html></html>"])(
    "still allows the WebView's own internal %s navigation",
    async (url) => {
      const expoLinking = jest.requireMock("expo-linking");
      await render(
        <EdgelessWebview uri="https://volksverpetzer.de/impressum-volksverpetzer/" />,
      );

      const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
        url,
        isTopFrame: true,
      });

      expect(result).toBe(true);
      expect(expoLinking.openURL).not.toHaveBeenCalled();
    },
  );
});

describe("EdgelessWebview redirects", () => {
  const uri = "https://volksverpetzer.de/ltw-lsa";
  const target = "https://volksverpetzer.de/analyse/foo/";

  beforeEach(() => {
    mockLastWebViewProps = null;
    jest.clearAllMocks();
  });

  it("replaces the screen for a redirect to another path before the page loaded", async () => {
    // Regression: a shortlink like /ltw-lsa 301s to the article. Pushing
    // that as a new screen (like a tap) cancelled this load and left an
    // empty WebView behind it in the back stack.
    const linkingHelpers = jest.requireMock("#/helpers/Linking");
    await render(<EdgelessWebview uri={uri} />);

    const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: target,
      isTopFrame: true,
      navigationType: "other",
    });

    expect(result).toBe(false);
    expect(linkingHelpers.onLinkPress).toHaveBeenCalledWith(
      target,
      expect.anything(),
      uri,
      { replace: true },
    );
  });

  it("lets a redirect leaving the app's routes load in place", async () => {
    const linkingHelpers = jest.requireMock("#/helpers/Linking");
    await render(<EdgelessWebview uri={uri} />);

    const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: "https://example.com/somewhere/",
      isTopFrame: true,
      navigationType: "other",
    });

    expect(result).toBe(true);
    expect(linkingHelpers.onLinkPress).not.toHaveBeenCalled();
  });

  it("pushes a link tapped after the page loaded", async () => {
    const linkingHelpers = jest.requireMock("#/helpers/Linking");
    await render(<EdgelessWebview uri={uri} />);
    await fireLoadEnd(target);

    const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: "https://volksverpetzer.de/other-page/",
      isTopFrame: true,
      navigationType: "other",
    });

    expect(result).toBe(false);
    expect(linkingHelpers.onLinkPress).toHaveBeenCalledWith(
      "https://volksverpetzer.de/other-page/",
      expect.anything(),
      uri,
    );
  });

  it("pushes an iOS tap even while the page is still loading", async () => {
    const linkingHelpers = jest.requireMock("#/helpers/Linking");
    await render(<EdgelessWebview uri={uri} />);

    mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: "https://volksverpetzer.de/other-page/",
      isTopFrame: true,
      navigationType: "click",
    });

    expect(linkingHelpers.onLinkPress).toHaveBeenCalledWith(
      "https://volksverpetzer.de/other-page/",
      expect.anything(),
      uri,
    );
  });

  it("still treats the slash retry's redirect as a redirect despite the 404 page's late load end", async () => {
    // /ltw-lsa/ 404s, the retry loads /ltw-lsa, which then 301s. The 404
    // page's own onLoadEnd can arrive after the retry started.
    const linkingHelpers = jest.requireMock("#/helpers/Linking");
    await render(<EdgelessWebview uri="https://volksverpetzer.de/ltw-lsa/" />);
    await fireHttpError("https://volksverpetzer.de/ltw-lsa/", 404);
    await fireLoadEnd("https://volksverpetzer.de/ltw-lsa/");

    mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: target,
      isTopFrame: true,
      navigationType: "other",
    });

    expect(linkingHelpers.onLinkPress).toHaveBeenCalledWith(
      target,
      expect.anything(),
      "https://volksverpetzer.de/ltw-lsa",
      { replace: true },
    );
  });

  it("treats navigations as redirects again after the uri prop changes", async () => {
    const linkingHelpers = jest.requireMock("#/helpers/Linking");
    const { rerender } = await render(
      <EdgelessWebview uri="https://volksverpetzer.de/first/" />,
    );
    await fireLoadEnd("https://volksverpetzer.de/first/");

    await act(async () => {
      rerender(<EdgelessWebview uri={uri} />);
      await Promise.resolve();
    });

    mockLastWebViewProps.onShouldStartLoadWithRequest({
      url: target,
      isTopFrame: true,
      navigationType: "other",
    });

    expect(linkingHelpers.onLinkPress).toHaveBeenCalledWith(
      target,
      expect.anything(),
      uri,
      { replace: true },
    );
  });
});

describe("EdgelessWebview same-page check", () => {
  beforeEach(() => {
    mockLastWebViewProps = null;
    jest.clearAllMocks();
  });

  it.each(["https://www.instagram.com/", "https://t.me/"])(
    "hands a link to another site's front page (%s) off from a root page",
    async (url) => {
      // Regression: the same-page check compared paths only, so on a root
      // page (empty path) any other site's front page counted as "the same
      // page" and loaded inside the app.
      const linkingHelpers = jest.requireMock("#/helpers/Linking");
      await render(<EdgelessWebview uri="https://volksverpetzer.de/" />);
      await fireLoadEnd("https://volksverpetzer.de/");

      const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
        url,
        isTopFrame: true,
        navigationType: "click",
      });

      expect(result).toBe(false);
      expect(linkingHelpers.onLinkPress).toHaveBeenCalledWith(
        url,
        expect.anything(),
        "https://volksverpetzer.de/",
      );
    },
  );

  it.each([
    "https://volksverpetzer.de/ltw-lsa/",
    "https://www.volksverpetzer.de/ltw-lsa",
  ])("still allows the same page under %s", async (url) => {
    const linkingHelpers = jest.requireMock("#/helpers/Linking");
    await render(<EdgelessWebview uri="https://volksverpetzer.de/ltw-lsa" />);

    const result = mockLastWebViewProps.onShouldStartLoadWithRequest({
      url,
      isTopFrame: true,
      navigationType: "other",
    });

    expect(result).toBe(true);
    expect(linkingHelpers.onLinkPress).not.toHaveBeenCalled();
  });

  it("does not retry the slash for a 404 on another host with the same path", async () => {
    await render(<EdgelessWebview uri="https://volksverpetzer.de/ltw-lsa/" />);

    await fireHttpError("https://cdn.example.com/ltw-lsa/", 404);

    expect(mockLastWebViewProps.source).toEqual({
      uri: "https://volksverpetzer.de/ltw-lsa/",
    });
  });
});

describe("EdgelessWebview source tracking", () => {
  beforeEach(() => {
    mockLastWebViewProps = null;
    mockRecordSourceClick.mockClear();
  });

  it("injects the source click listener alongside the Complianz blocker", async () => {
    await render(<EdgelessWebview uri="https://volksverpetzer.de/a/" />);

    const script = mockLastWebViewProps.injectedJavaScriptBeforeContentLoaded;
    expect(script).toEqual(expect.stringContaining("vvp:source-click"));
    expect(script).toEqual(
      expect.stringContaining("complianz-gdpr/cookiebanner/js/complianz"),
    );
    // Injected again after load: Android doesn't reliably run the early one.
    expect(mockLastWebViewProps.injectedJavaScript).toEqual(
      expect.stringContaining("vvp:source-click"),
    );
  });

  it("records a source click the page reports", async () => {
    await render(<EdgelessWebview uri="https://volksverpetzer.de/a/" />);
    const data = JSON.stringify({
      type: "vvp:source-click",
      href: "https://example.org/source",
      title: "A",
    });

    await act(async () => {
      mockLastWebViewProps.onMessage({
        nativeEvent: { data, url: "https://volksverpetzer.de/a/" },
      });
      await Promise.resolve();
    });

    expect(mockRecordSourceClick).toHaveBeenCalledWith({
      href: "https://example.org/source",
      pageUrl: "https://volksverpetzer.de/a/",
      title: "A",
    });
  });

  it("attributes an origin-only message (Android) to the loaded page", async () => {
    // Android's WebMessageListener reports only the sender's origin as the
    // message URL, so the article path comes from the page the WebView loaded.
    await render(<EdgelessWebview uri="https://volksverpetzer.de/artikel/" />);
    await fireLoadEnd("https://volksverpetzer.de/artikel/");
    const data = JSON.stringify({
      type: "vvp:source-click",
      href: "https://example.org/source",
    });

    await act(async () => {
      mockLastWebViewProps.onMessage({
        nativeEvent: { data, url: "https://volksverpetzer.de" },
      });
      await Promise.resolve();
    });

    expect(mockRecordSourceClick).toHaveBeenCalledWith(
      expect.objectContaining({
        pageUrl: "https://volksverpetzer.de/artikel/",
      }),
    );
  });

  it("ignores messages from another origin than the loaded page", async () => {
    await render(<EdgelessWebview uri="https://volksverpetzer.de/a/" />);
    await fireLoadEnd("https://volksverpetzer.de/a/");
    const data = JSON.stringify({
      type: "vvp:source-click",
      href: "https://example.org/source",
    });

    await act(async () => {
      mockLastWebViewProps.onMessage({
        nativeEvent: { data, url: "https://www.pruefpunkt.org" },
      });
      await Promise.resolve();
    });

    expect(mockRecordSourceClick).not.toHaveBeenCalled();
  });

  it("logs instead of throwing when saving the source fails", async () => {
    const error = new Error("disk full");
    mockRecordSourceClick.mockRejectedValueOnce(error);
    const consoleWarn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => {});
    await render(<EdgelessWebview uri="https://volksverpetzer.de/a/" />);
    const data = JSON.stringify({
      type: "vvp:source-click",
      href: "https://example.org/source",
    });

    await act(async () => {
      mockLastWebViewProps.onMessage({
        nativeEvent: { data, url: "https://volksverpetzer.de/a/" },
      });
      await Promise.resolve();
    });

    expect(consoleWarn).toHaveBeenCalledWith("Failed to save source:", error);
    consoleWarn.mockRestore();
  });

  it("ignores unrelated page messages", async () => {
    await render(<EdgelessWebview uri="https://volksverpetzer.de/a/" />);

    await act(async () => {
      mockLastWebViewProps.onMessage({
        nativeEvent: { data: "hello", url: "https://volksverpetzer.de/a/" },
      });
      await Promise.resolve();
    });

    expect(mockRecordSourceClick).not.toHaveBeenCalled();
  });
});

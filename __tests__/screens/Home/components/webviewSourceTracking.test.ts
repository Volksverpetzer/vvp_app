import Statistics from "#/helpers/Statistics";
import SourcesStore from "#/helpers/Stores/SourcesStore";
import {
  SOURCE_CLICK_SCRIPT,
  parseSourceClickMessage,
  recordSourceClick,
} from "#/screens/Home/components/webviewSourceTracking";

const mockConfig = {
  wpUrl: "https://www.mimikama.org",
  feeds: { wp: [{ handle: "https://www.mimikama.org" }] },
  enableEngagement: true,
};
jest.mock("#/constants/Config", () => ({
  __esModule: true,
  get default() {
    return mockConfig;
  },
}));

jest.mock("#/helpers/Stores/SourcesStore", () => ({
  __esModule: true,
  default: { onAddSource: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock("#/helpers/Statistics", () => ({
  __esModule: true,
  default: { countSourceChecked: jest.fn().mockResolvedValue(undefined) },
}));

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
}));

const PAGE_URL = "https://www.mimikama.org/bgh-haftung-impfung/";

/**
 * Runs SOURCE_CLICK_SCRIPT against a minimal stand-in DOM and returns a
 * function that simulates a click on a link. A link is described by the
 * selectors its `closest()` should match (standing in for its position in the
 * page), so this exercises the script's own decisions; that the selectors
 * match the right elements on the real site is checked against the live page.
 */
const loadScript = ({
  bodyClasses = ["single-post"],
  heading = "BGH: Bund haftet",
}: { bodyClasses?: string[]; heading?: string | null } = {}) => {
  let clickListener: ((event: unknown) => void) | undefined;
  const postMessage = jest.fn();
  const document = {
    title: "Fallback title – Mimikama",
    body: { classList: { contains: (c: string) => bodyClasses.includes(c) } },
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      if (type === "click") clickListener = listener;
    },
    querySelector: () => (heading === null ? null : { textContent: heading }),
  };
  const window = {
    ReactNativeWebView: { postMessage },
    location: { href: PAGE_URL },
  };
  new Function("document", "window", "location", SOURCE_CLICK_SCRIPT)(
    document,
    window,
    window.location,
  );

  const click = (href: string, matches: string[]) => {
    const link = {
      href,
      closest: (selector: string) =>
        selector.split(",").some((s) => matches.includes(s.trim()))
          ? link
          : null,
    };
    const target = {
      closest: (selector: string) => (selector === "a[href]" ? link : null),
    };
    clickListener?.({ target });
  };
  return { click, postMessage };
};

describe("SOURCE_CLICK_SCRIPT", () => {
  it("reports a link in the article text of a post", () => {
    const { click, postMessage } = loadScript();
    click("https://www.bundesgerichtshof.de/pm", [".entry-content"]);

    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(parseSourceClickMessage(postMessage.mock.calls[0][0])).toEqual({
      href: "https://www.bundesgerichtshof.de/pm",
      pageUrl: PAGE_URL,
      title: "BGH: Bund haftet",
    });
  });

  it("reports a link in Volksverpetzer's Divi post content", () => {
    const { click, postMessage } = loadScript();
    click("https://www.tagesschau.de/x", [".et_pb_post_content"]);
    expect(postMessage).toHaveBeenCalledTimes(1);
  });

  it("ignores links outside the article text, e.g. in the footer", () => {
    const { click, postMessage } = loadScript();
    click("https://www.instagram.com/mimikama_org", []);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it.each(["aside", "nav", "dialog", ".shariff", '[class*="share"]'])(
    "ignores links inside %s within the article text",
    (container) => {
      const { click, postMessage } = loadScript();
      click("https://steady.page/plans/x", [".entry-content", container]);
      expect(postMessage).not.toHaveBeenCalled();
    },
  );

  it("ignores pages that aren't a single post", () => {
    const { click, postMessage } = loadScript({ bodyClasses: ["page"] });
    click("https://example.org/", [".entry-content"]);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("falls back to the document title without a heading", () => {
    const { click, postMessage } = loadScript({ heading: null });
    click("https://example.org/", [".entry-content"]);
    expect(parseSourceClickMessage(postMessage.mock.calls[0][0])?.title).toBe(
      "Fallback title – Mimikama",
    );
  });
});

describe("parseSourceClickMessage", () => {
  it.each([
    "not json",
    JSON.stringify({ type: "other", href: "https://a.de" }),
    JSON.stringify({ type: "vvp:source-click", href: "javascript:alert(1)" }),
    JSON.stringify({ type: "vvp:source-click", href: "https://a.de" }),
  ])("rejects %s", (data) => {
    expect(parseSourceClickMessage(data)).toBeUndefined();
  });
});

describe("recordSourceClick", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConfig.enableEngagement = true;
  });

  it("saves an external source under the article's slug", async () => {
    await recordSourceClick({
      href: "https://www.bundesgerichtshof.de/pm",
      pageUrl: "https://www.mimikama.org/bgh-haftung-impfung/#quellen",
      title: "BGH: Bund haftet",
    });

    expect(SourcesStore.onAddSource).toHaveBeenCalledWith(
      "https://www.bundesgerichtshof.de/pm",
      "bgh-haftung-impfung",
      "BGH: Bund haftet",
    );
    expect(Statistics.countSourceChecked).toHaveBeenCalledTimes(1);
  });

  it("uses the last path segment as slug for /category/slug/ permalinks", async () => {
    await recordSourceClick({
      href: "https://example.org/",
      pageUrl: "https://volksverpetzer.de/analyse/some-article/",
      title: "T",
    });
    expect(SourcesStore.onAddSource).toHaveBeenCalledWith(
      "https://example.org/",
      "some-article",
      "T",
    );
  });

  it("skips links to the site itself (www-insensitive)", async () => {
    await recordSourceClick({
      href: "https://mimikama.org/other-article/",
      pageUrl: PAGE_URL,
      title: "T",
    });
    expect(SourcesStore.onAddSource).not.toHaveBeenCalled();
  });

  it("does nothing with engagement disabled", async () => {
    mockConfig.enableEngagement = false;
    await recordSourceClick({
      href: "https://example.org/",
      pageUrl: PAGE_URL,
      title: "T",
    });
    expect(SourcesStore.onAddSource).not.toHaveBeenCalled();
    expect(Statistics.countSourceChecked).not.toHaveBeenCalled();
  });
});

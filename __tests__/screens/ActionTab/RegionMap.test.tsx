import { describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { useFocusEffect } from "expo-router";
import { Platform } from "react-native";

import { radii } from "#/constants/BorderRadius";
import { spacing } from "#/constants/Spacing";
import RegionMap from "#/screens/ActionTab/components/RegionMap";

const mockGetRegions = jest.fn<(metric: string) => Promise<string>>();
jest.mock("#/helpers/network/Action", () => ({
  getRegions: (metric: string) => mockGetRegions(metric),
}));

let mockApiUrl = "https://volksverpetzer-app.de";
jest.mock("#/helpers/apiUrl", () => ({
  getApiUrl: () => mockApiUrl,
}));

const flatten = (style: unknown): Record<string, unknown> => {
  const parts = Array.isArray(style) ? style.flat(Infinity) : [style];
  return Object.assign({}, ...parts.filter(Boolean));
};

// Asserts every text appears in the rendered tree, in the given order.
const expectRenderedInOrder = (tree: unknown, texts: string[]) => {
  const json = JSON.stringify(tree);
  const positions = texts.map((text) => json.indexOf(JSON.stringify(text)));
  expect(positions.every((position) => position >= 0)).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
};

const findExpoImageNode = (node: any): any => {
  if (!node) return undefined;
  if (node.type === "ViewManagerAdapter_ExpoImage") return node;
  for (const child of node.children ?? []) {
    if (typeof child !== "object") continue;
    const found = findExpoImageNode(child);
    if (found) return found;
  }
  return undefined;
};

// region,name,pageviews — five DE regions so both the top-3 ranking and the
// "rest" list render.
const csv = [
  "DE-BY,Bayern,500",
  "DE-BE,Berlin,400",
  "DE-HH,Hamburg,300",
  "DE-NW,Nordrhein-Westfalen,200",
  "DE-HE,Hessen,100",
].join("\n");

describe("RegionMap", () => {
  it("ranks the top 3 regions by pageviews, highest first", async () => {
    mockGetRegions.mockResolvedValue(csv);
    const { findByText } = await render(<RegionMap />);
    // Confirms both the sort (highest pageviews first) and the "1./2./3."
    // vs. "4./5." rendering split at the top-3 boundary.
    expect(await findByText(" Bayern")).toBeTruthy();
    expect(await findByText("4. Nordrhein-Westfalen")).toBeTruthy();
    expect(await findByText("5. Hessen")).toBeTruthy();
  });

  // Regression guard: values are per-capita floats. parseInt truncated them,
  // so 12.1 and 12.9 tied (CSV order won), everything below 1 became 0 and
  // "5e-05" became 5.
  it("ranks by the full decimal value, including small and scientific ones", async () => {
    mockGetRegions.mockResolvedValue(
      [
        "DE-HB,Bremen,12.1",
        "DE-SL,Saarland,5e-05",
        "DE-BE,Berlin,12.9",
        "DE-SN,Sachsen,0.2",
        "DE-TH,Thüringen,0.7",
      ].join("\n"),
    );
    const { findByText, toJSON } = await render(<RegionMap />);
    await findByText("5. Saarland");
    expectRenderedInOrder(toJSON(), [
      " Berlin",
      " Bremen",
      " Thüringen",
      "4. Sachsen",
      "5. Saarland",
    ]);
  });

  it("orders exact ties by region code and sinks unusable values", async () => {
    mockGetRegions.mockResolvedValue(
      [
        "DE-NW,Nordrhein-Westfalen,abc",
        "DE-HH,Hamburg,3.5",
        "DE-BY,Bayern,",
        "DE-BE,Berlin,3.5",
        "DE-HE,Hessen,1",
      ].join("\n"),
    );
    const { findByText, toJSON } = await render(<RegionMap />);
    await findByText("5. Nordrhein-Westfalen");
    expectRenderedInOrder(toJSON(), [
      " Berlin",
      " Hamburg",
      " Hessen",
      "4. Bayern",
      "5. Nordrhein-Westfalen",
    ]);
  });

  it("renders nothing extra when the feed returns no regions", async () => {
    mockGetRegions.mockResolvedValue("");
    const { queryByText } = await render(<RegionMap />);
    await waitFor(() => {
      expect(queryByText("Ranking")).toBeTruthy();
    });
    expect(queryByText(/^\d\./)).toBeNull();
  });

  // Regression guard: the top-3 rows used to carry their own margin: 3,
  // where two adjacent rows' margins summed to the real gap (3+3=6). That
  // was flipped to a single `gap` on the wrapping list — reusing the old
  // per-row value directly (spacing.xs) would have silently tightened the
  // on-screen spacing between rows and left the left inset overshooting the
  // original ~3px. See this PR.
  it("keeps the ranking list's gap and left inset at their fixed values", async () => {
    mockGetRegions.mockResolvedValue(csv);
    const { findByText, toJSON } = await render(<RegionMap />);
    await findByText(" Bayern");

    const findRankingList = (node: any): any => {
      if (!node) return undefined;
      const style = flatten(node.props?.style);
      if ("paddingLeft" in style && "gap" in style) return node;
      for (const child of node.children ?? []) {
        if (typeof child !== "object") continue;
        const found = findRankingList(child);
        if (found) return found;
      }
      return undefined;
    };

    const list = findRankingList(toJSON());
    expect(list).toBeDefined();
    const style = flatten(list.props.style);
    expect(style.gap).toBe(spacing.sm);
    expect(style.paddingLeft).toBe(spacing.xs);
  });

  // Regression guard: the card used to bleed to a flat bottom edge (rounded
  // top corners only), matching native's real tab bar underneath it. Web
  // has no such chrome to blend into, so it now carries a fixed bottom
  // padding and rounds all four corners on every platform. See this PR.
  it("pads the bottom and rounds all four corners", async () => {
    mockGetRegions.mockResolvedValue(csv);

    const { findByText, toJSON } = await render(<RegionMap />);
    await findByText(" Bayern");
    const style = flatten((toJSON() as any).props.style);
    expect(style.paddingBottom).toBe(40);
    expect(style.borderRadius).toBe(radii.xxl);
  });

  // Regression guard: Cache-Control isn't CORS-safelisted, so sending it on
  // web forces a preflight the map proxy doesn't answer and the image
  // silently never loads. See this PR.
  it("omits the Cache-Control source header on web but keeps it on native", async () => {
    mockGetRegions.mockResolvedValue(csv);

    const { findByText, toJSON } = await render(<RegionMap />);
    await findByText(" Bayern");
    expect(findExpoImageNode(toJSON()).props.source[0].headers).toEqual({
      "Cache-Control": "max-age=604800",
    });

    const platform = jest.replaceProperty(Platform, "OS", "web");
    try {
      const web = await render(<RegionMap />);
      await web.findByText(" Bayern");
      expect(
        findExpoImageNode(web.toJSON()).props.source[0].headers,
      ).toBeUndefined();
    } finally {
      platform.restore();
    }
  });

  it("reloads map and ranking from a server address changed while mounted", async () => {
    mockGetRegions.mockResolvedValue(csv);
    let onFocus: (() => void) | undefined;
    (useFocusEffect as jest.Mock).mockImplementation((callback: unknown) => {
      onFocus = callback as () => void;
    });

    const { findByText, toJSON } = await render(<RegionMap />);
    await findByText(" Bayern");
    const callsBefore = mockGetRegions.mock.calls.length;

    // The user saves a different FOSS server in Settings, then returns.
    mockApiUrl = "https://self-hosted.example";
    await act(() => {
      onFocus?.();
    });

    await waitFor(() =>
      expect(mockGetRegions.mock.calls.length).toBe(callsBefore + 1),
    );
    expect(findExpoImageNode(toJSON()).props.source[0].uri).toMatch(
      /^https:\/\/self-hosted\.example\/proxy\/map\?metric=shares&week=/,
    );
    mockApiUrl = "https://volksverpetzer-app.de";
  });

  it("ignores a late response from the previous server", async () => {
    let resolveOld: (csv: string) => void = () => {};
    mockGetRegions
      .mockReturnValueOnce(
        new Promise<string>((resolve) => {
          resolveOld = resolve;
        }),
      )
      .mockResolvedValueOnce("DE-HE,Hessen,999");
    let onFocus: (() => void) | undefined;
    (useFocusEffect as jest.Mock).mockImplementation((callback: unknown) => {
      onFocus = callback as () => void;
    });

    const { findByText, queryByText } = await render(<RegionMap />);

    // The address changes while the first request is still pending.
    mockApiUrl = "https://self-hosted.example";
    await act(() => {
      onFocus?.();
    });
    expect(await findByText(" Hessen")).toBeTruthy();

    // The old server answers last; its ranking must not replace the new one.
    await act(async () => {
      resolveOld(csv);
      await Promise.resolve();
    });
    expect(queryByText(" Bayern")).toBeNull();
    expect(queryByText(" Hessen")).toBeTruthy();
    mockApiUrl = "https://volksverpetzer-app.de";
  });

  it("starts on shares and switches map, ranking and caption to views", async () => {
    mockGetRegions.mockImplementation((metric) =>
      Promise.resolve(
        metric === "shares" ? "DE-HE,Hessen,3.7" : "DE-HH,Hamburg,116.8",
      ),
    );
    const { findByText, getByText, queryByText, toJSON } = await render(
      <RegionMap />,
    );
    expect(await findByText(" Hessen")).toBeTruthy();
    expect(mockGetRegions).toHaveBeenLastCalledWith("shares");
    expect(
      getByText("Geteilte Artikel pro 100.000 Einwohner, letzte 7 Tage"),
    ).toBeTruthy();
    expect(findExpoImageNode(toJSON()).props.source[0].uri).toContain(
      "/proxy/map?metric=shares&",
    );

    fireEvent.press(getByText("Gelesen"));

    expect(await findByText(" Hamburg")).toBeTruthy();
    expect(queryByText(" Hessen")).toBeNull();
    expect(mockGetRegions).toHaveBeenLastCalledWith("views");
    expect(
      getByText("Artikelaufrufe pro 100.000 Einwohner, letzte 7 Tage"),
    ).toBeTruthy();
    expect(findExpoImageNode(toJSON()).props.source[0].uri).toContain(
      "/proxy/map?metric=views&",
    );
  });

  it("keeps a loaded ranking when switching back instead of refetching", async () => {
    mockGetRegions.mockResolvedValue(csv);
    const { findByText, getByText } = await render(<RegionMap />);
    await findByText(" Bayern");
    fireEvent.press(getByText("Gelesen"));
    await waitFor(() => expect(mockGetRegions).toHaveBeenCalledWith("views"));
    const calls = mockGetRegions.mock.calls.length;

    fireEvent.press(getByText("Geteilt"));
    expect(await findByText(" Bayern")).toBeTruthy();
    expect(mockGetRegions.mock.calls.length).toBe(calls);
  });

  it("tries a failed metric again after switching back to it", async () => {
    mockGetRegions.mockClear();
    // getRegions returns "" when the request fails.
    mockGetRegions.mockResolvedValueOnce("").mockResolvedValue(csv);
    const { findByText, getByText, queryByText } = await render(<RegionMap />);
    await waitFor(() => expect(mockGetRegions).toHaveBeenCalledTimes(1));
    expect(queryByText(" Bayern")).toBeNull();

    fireEvent.press(getByText("Gelesen"));
    await findByText(" Bayern");
    fireEvent.press(getByText("Geteilt"));

    await waitFor(() => expect(mockGetRegions).toHaveBeenCalledTimes(3));
    expect(mockGetRegions).toHaveBeenLastCalledWith("shares");
    expect(await findByText(" Bayern")).toBeTruthy();
  });

  it("ignores a late response for the metric switched away from", async () => {
    let resolveShares: (csv: string) => void = () => {};
    mockGetRegions.mockImplementation((metric) =>
      metric === "shares"
        ? new Promise<string>((resolve) => {
            resolveShares = resolve;
          })
        : Promise.resolve("DE-HH,Hamburg,116.8"),
    );
    const { findByText, getByText, queryByText } = await render(<RegionMap />);

    fireEvent.press(getByText("Gelesen"));
    expect(await findByText(" Hamburg")).toBeTruthy();

    await act(async () => {
      resolveShares("DE-HE,Hessen,3.7");
      await Promise.resolve();
    });
    expect(queryByText(" Hessen")).toBeNull();
    expect(queryByText(" Hamburg")).toBeTruthy();
  });
});

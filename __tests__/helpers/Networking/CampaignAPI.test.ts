import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

import Config from "#/constants/Config";
import {
  fetchCampaign,
  fetchCampaignSummary,
  isCampaignActive,
  parseCampaign,
  parseCampaignSummary,
} from "#/helpers/network/CampaignAPI";
import type { CampaignEntry } from "#/types";

const valid: CampaignEntry = {
  id: "xmas2026",
  title: "Hilf uns durch 2027",
  actionLabel: "Jetzt unterstützen",
  route: "https://volksverpetzer.de/weihnachten/",
};

describe("parseCampaign", () => {
  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("keeps a valid entry including optional fields", () => {
    const entry = {
      ...valid,
      summaryUrl:
        "https://crowdfunding.volksverpetzer.de/api/campaign-summary?campaign=xmas2026",
      startsAt: "2026-12-01",
      endsAt: "2026-12-31T23:59:59+01:00",
    };
    expect(parseCampaign(entry)).toEqual(entry);
  });

  it("keeps an amount prefix and rejects an empty or non-string one", () => {
    expect(parseCampaign({ ...valid, amountPrefix: "Monatlich:" })).toEqual({
      ...valid,
      amountPrefix: "Monatlich:",
    });
    expect(parseCampaign({ ...valid, amountPrefix: " " })).toBeUndefined();
    expect(parseCampaign({ ...valid, amountPrefix: 1 })).toBeUndefined();
  });

  it("accepts in-app routes", () => {
    expect(parseCampaign({ ...valid, route: "/support" })).toEqual({
      ...valid,
      route: "/support",
    });
  });

  it("rejects entries missing a required field", () => {
    for (const key of ["id", "title", "actionLabel", "route"] as const) {
      const { [key]: _omitted, ...rest } = valid;
      expect(parseCampaign(rest)).toBeUndefined();
    }
    expect(parseCampaign({ ...valid, title: "  " })).toBeUndefined();
  });

  it("rejects unsafe routes and summary URLs", () => {
    expect(
      parseCampaign({ ...valid, route: "javascript:alert(1)" }),
    ).toBeUndefined();
    expect(
      parseCampaign({ ...valid, summaryUrl: "http://example.org/summary" }),
    ).toBeUndefined();
    expect(parseCampaign({ ...valid, summaryUrl: 42 })).toBeUndefined();
  });

  it("rejects unsupported dates", () => {
    expect(parseCampaign({ ...valid, endsAt: "31.12.2026" })).toBeUndefined();
    expect(
      parseCampaign({ ...valid, startsAt: "2026-12-01T00:00:00" }),
    ).toBeUndefined();
  });

  it("rejects non-objects", () => {
    expect(parseCampaign(null)).toBeUndefined();
    expect(parseCampaign([valid])).toBeUndefined();
    expect(parseCampaign("xmas")).toBeUndefined();
  });
});

describe("parseCampaignSummary", () => {
  it("reads goal, total and live flag, ignoring other fields", () => {
    expect(
      parseCampaignSummary({
        goal: 35000,
        totalRaised: 24208,
        live: true,
        lastDonations: [],
      }),
    ).toEqual({ goal: 35000, totalRaised: 24208, live: true });
  });

  it("rejects unusable summaries", () => {
    expect(parseCampaignSummary(null)).toBeUndefined();
    expect(
      parseCampaignSummary({ goal: 0, totalRaised: 1, live: true }),
    ).toBeUndefined();
    expect(
      parseCampaignSummary({ goal: 100, totalRaised: -1, live: true }),
    ).toBeUndefined();
    expect(
      parseCampaignSummary({ goal: "100", totalRaised: 1, live: true }),
    ).toBeUndefined();
    expect(
      parseCampaignSummary({ goal: 100, totalRaised: 1, live: "yes" }),
    ).toBeUndefined();
  });
});

describe("isCampaignActive", () => {
  const now = new Date("2026-12-18T12:00:00+01:00");

  it("is active without a window", () => {
    expect(isCampaignActive(valid, now)).toBe(true);
  });

  it("respects startsAt and endsAt", () => {
    expect(
      isCampaignActive(
        { ...valid, startsAt: "2026-12-19T00:00:00+01:00" },
        now,
      ),
    ).toBe(false);
    expect(
      isCampaignActive({ ...valid, endsAt: "2026-12-18T11:59:59+01:00" }, now),
    ).toBe(false);
    expect(
      isCampaignActive(
        {
          ...valid,
          startsAt: "2026-12-01T00:00:00+01:00",
          endsAt: "2026-12-31T23:59:59+01:00",
        },
        now,
      ),
    ).toBe(true);
  });
});

describe("fetchCampaign", () => {
  const originalUrl = Config.announcementsUrl;
  const fetchMock = jest.fn<typeof fetch>();

  beforeEach(() => {
    (globalThis as any).fetch = fetchMock;
    fetchMock.mockReset();
    Config.announcementsUrl = "https://cdn.example/announcements/vvp.json";
  });
  afterEach(() => {
    Config.announcementsUrl = originalUrl;
    jest.restoreAllMocks();
  });

  it("returns the campaign from the announcements document", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ announcements: [], campaign: valid }), {
        status: 200,
      }),
    );
    await expect(fetchCampaign()).resolves.toEqual(valid);
  });

  it("returns null when the document has no campaign", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ announcements: [] }), { status: 200 }),
    );
    await expect(fetchCampaign()).resolves.toBeNull();
  });

  it("returns null for a malformed campaign so it is switched off", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ announcements: [], campaign: { id: "x" } }),
        { status: 200 },
      ),
    );
    await expect(fetchCampaign()).resolves.toBeNull();
  });

  it("returns undefined for an unusable document or a missing file", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("<html>error</html>", { status: 200 }),
    );
    await expect(fetchCampaign()).resolves.toBeUndefined();
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    await expect(fetchCampaign()).resolves.toBeUndefined();
  });

  it("returns undefined without fetching when no URL is configured", async () => {
    Config.announcementsUrl = undefined;
    await expect(fetchCampaign()).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("fetchCampaignSummary", () => {
  const fetchMock = jest.fn<typeof fetch>();

  beforeEach(() => {
    (globalThis as any).fetch = fetchMock;
    fetchMock.mockReset();
  });

  it("fetches and validates the summary", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ goal: 35000, totalRaised: 24208, live: true }),
        { status: 200 },
      ),
    );
    await expect(
      fetchCampaignSummary("https://cf.example/api/summary?campaign=x"),
    ).resolves.toEqual({ goal: 35000, totalRaised: 24208, live: true });
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://cf.example/api/summary?campaign=x",
    );
  });
});

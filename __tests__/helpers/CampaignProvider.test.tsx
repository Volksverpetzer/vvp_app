import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { PropsWithChildren } from "react";
import { AppState } from "react-native";

import {
  fetchCampaign,
  fetchCampaignSummary,
} from "#/helpers/network/CampaignAPI";
import {
  CampaignProvider,
  useCampaign,
} from "#/helpers/provider/CampaignProvider";
import type { CampaignEntry } from "#/types";

jest.mock("#/helpers/network/CampaignAPI", () => ({
  ...jest.requireActual<object>("#/helpers/network/CampaignAPI"),
  fetchCampaign: jest.fn(),
  fetchCampaignSummary: jest.fn(),
}));

const mockFetchCampaign = fetchCampaign as jest.MockedFunction<
  typeof fetchCampaign
>;
const mockFetchSummary = fetchCampaignSummary as jest.MockedFunction<
  typeof fetchCampaignSummary
>;

const campaign: CampaignEntry = {
  id: "xmas2026",
  title: "Hilf uns durch 2027",
  actionLabel: "Jetzt unterstützen",
  route: "https://volksverpetzer.de/weihnachten/",
  summaryUrl: "https://cf.example/api/summary?campaign=xmas2026",
};

const wrapper = ({ children }: PropsWithChildren) => (
  <CampaignProvider>{children}</CampaignProvider>
);

describe("CampaignProvider", () => {
  let appStateListener: ((state: string) => void) | undefined;

  beforeEach(() => {
    mockFetchCampaign.mockReset();
    mockFetchSummary.mockReset();
    jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_type, listener) => {
        appStateListener = listener as (state: string) => void;
        return { remove: jest.fn() } as any;
      });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    appStateListener = undefined;
  });

  it("provides the campaign and its progress", async () => {
    mockFetchCampaign.mockResolvedValue(campaign);
    mockFetchSummary.mockResolvedValue({
      goal: 35000,
      totalRaised: 24208,
      live: true,
    });
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() =>
      expect(result.current.summary).toEqual({
        goal: 35000,
        totalRaised: 24208,
        live: true,
      }),
    );
    expect(result.current.campaign).toEqual(campaign);
    expect(mockFetchSummary.mock.calls[0][0]).toBe(campaign.summaryUrl);
  });

  it("keeps the campaign when its progress can't be loaded", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    mockFetchCampaign.mockResolvedValue(campaign);
    mockFetchSummary.mockRejectedValue(new Error("offline"));
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(result.current.campaign).toEqual(campaign));
    expect(result.current.summary).toBeUndefined();
  });

  it("hides the campaign once the crowdfunding backend ends it", async () => {
    mockFetchCampaign.mockResolvedValue(campaign);
    mockFetchSummary.mockResolvedValue({
      goal: 35000,
      totalRaised: 24208,
      live: false,
    });
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(mockFetchSummary).toHaveBeenCalled());
    await act(async () => {});
    expect(result.current.campaign).toBeUndefined();
    expect(result.current.summary).toBeUndefined();
  });

  it("provides nothing when the file has no campaign", async () => {
    mockFetchCampaign.mockResolvedValue(null);
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(mockFetchCampaign).toHaveBeenCalled());
    expect(result.current.campaign).toBeUndefined();
    expect(mockFetchSummary).not.toHaveBeenCalled();
  });

  it("removes the campaign when a later file drops it", async () => {
    mockFetchCampaign.mockResolvedValueOnce({
      ...campaign,
      summaryUrl: undefined,
    });
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(result.current.campaign).toBeDefined());
    mockFetchCampaign.mockResolvedValueOnce(null);
    await act(() => {
      result.current.refresh();
    });
    await waitFor(() => expect(result.current.campaign).toBeUndefined());
  });

  it("keeps the campaign when a refresh returns an unusable file", async () => {
    mockFetchCampaign.mockResolvedValueOnce({
      ...campaign,
      summaryUrl: undefined,
    });
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(result.current.campaign).toBeDefined());
    mockFetchCampaign.mockResolvedValueOnce(undefined);
    await act(() => {
      result.current.refresh();
    });
    expect(result.current.campaign).toBeDefined();
  });

  it("re-checks endsAt when the app returns to the foreground", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-31T23:00:00+01:00") });
    mockFetchCampaign.mockResolvedValue({
      ...campaign,
      summaryUrl: undefined,
      endsAt: "2026-12-31T23:59:59+01:00",
    });
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(result.current.campaign).toBeDefined());
    jest.setSystemTime(new Date("2027-01-01T08:00:00+01:00"));
    await act(() => {
      appStateListener?.("active");
    });
    expect(result.current.campaign).toBeUndefined();
  });

  it("publishes a campaign only once its progress has settled", async () => {
    let resolveSummary!: (value: {
      goal: number;
      totalRaised: number;
      live: boolean;
    }) => void;
    mockFetchCampaign.mockResolvedValue(campaign);
    mockFetchSummary.mockReturnValue(
      new Promise((resolve) => (resolveSummary = resolve)),
    );
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(mockFetchSummary).toHaveBeenCalled());
    // Not shown without its bar, which would make the banner grow later.
    expect(result.current.campaign).toBeUndefined();

    await act(() => {
      resolveSummary({ goal: 35000, totalRaised: 24208, live: true });
    });
    expect(result.current.campaign).toEqual(campaign);
    expect(result.current.summary).toEqual({
      goal: 35000,
      totalRaised: 24208,
      live: true,
    });
  });

  it("keeps the last progress when a refresh of the same campaign fails", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    mockFetchCampaign.mockResolvedValue(campaign);
    mockFetchSummary.mockResolvedValueOnce({
      goal: 35000,
      totalRaised: 24208,
      live: true,
    });
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(result.current.summary).toBeDefined());
    mockFetchSummary.mockRejectedValueOnce(new Error("offline"));
    await act(() => {
      result.current.refresh();
    });
    await waitFor(() => expect(mockFetchSummary).toHaveBeenCalledTimes(2));
    expect(result.current.summary?.totalRaised).toBe(24208);
  });

  it("ends the campaign at endsAt while the app stays open", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-31T23:59:00+01:00") });
    mockFetchCampaign.mockResolvedValue({
      ...campaign,
      summaryUrl: undefined,
      endsAt: "2026-12-31T23:59:59+01:00",
    });
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(result.current.campaign).toBeDefined());
    await act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(result.current.campaign).toBeUndefined();
  });

  it("starts the campaign at startsAt while the app stays open", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-24T09:59:00+01:00") });
    mockFetchCampaign.mockResolvedValue({
      ...campaign,
      summaryUrl: undefined,
      startsAt: "2026-12-24T10:00:00+01:00",
    });
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(mockFetchCampaign).toHaveBeenCalled());
    await act(async () => {});
    expect(result.current.campaign).toBeUndefined();
    await act(() => {
      jest.advanceTimersByTime(61_000);
    });
    expect(result.current.campaign).toBeDefined();
  });

  it("re-checks the time window on refresh even when nothing changed", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-31T23:00:00+01:00") });
    const ending = {
      ...campaign,
      summaryUrl: undefined,
      endsAt: "2026-12-31T23:59:59+01:00",
    };
    mockFetchCampaign.mockResolvedValue(ending);
    const { result } = await renderHook(() => useCampaign(), { wrapper });
    await waitFor(() => expect(result.current.campaign).toBeDefined());
    // Clock jumps without timers firing (e.g. device asleep).
    jest.setSystemTime(new Date("2027-01-01T08:00:00+01:00"));
    await act(() => {
      result.current.refresh();
    });
    await waitFor(() => expect(result.current.campaign).toBeUndefined());
  });
});

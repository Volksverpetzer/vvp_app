import type { PropsWithChildren } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";

import {
  fetchCampaign,
  fetchCampaignSummary,
  isCampaignActive,
} from "#/helpers/network/CampaignAPI";
import { parseAnnouncementDate } from "#/helpers/utils/announcements";
import { isAbortError } from "#/helpers/utils/networking";
import type { CampaignEntry, CampaignSummary } from "#/types";

const MAX_TIMER_MS = 24 * 60 * 60 * 1000;

interface CampaignContextValue {
  /** The running campaign; undefined when none is active right now. */
  campaign?: CampaignEntry;
  /** Its progress, if the summary could be loaded. */
  summary?: CampaignSummary;
  /** Reloads campaign and progress (pull-to-refresh). */
  refresh: () => void;
}

const CampaignContext = createContext<CampaignContextValue>({
  refresh: () => {},
});

/**
 * Loads the donation campaign from the announcements file (see
 * fetchCampaign) and its progress from the crowdfunding summary, on mount,
 * whenever the app returns to the foreground and on `refresh()`. A campaign is
 * active while its `startsAt`/`endsAt` window includes now and the summary
 * doesn't report `live: false`. Nothing is cached: without a connection there
 * is no campaign to open anyway.
 */
export const CampaignProvider = ({ children }: PropsWithChildren) => {
  const [entry, setEntry] = useState<CampaignEntry | null>(null);
  const [summary, setSummary] = useState<CampaignSummary>();
  // Bumped after every load, on foreground and at the next startsAt/endsAt,
  // so the time window is re-checked against the clock.
  const [clockTick, setClockTick] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const entryIdRef = useRef<string | undefined>(undefined);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    const settle = (
      campaign: CampaignEntry | null,
      next: CampaignSummary | undefined,
    ) => {
      const sameCampaign = entryIdRef.current === campaign?.id;
      entryIdRef.current = campaign?.id;
      setEntry(campaign);
      // A failed refresh keeps the last progress of the same campaign.
      setSummary((previous) => next ?? (sameCampaign ? previous : undefined));
      setClockTick((tick) => tick + 1);
    };
    fetchCampaign(signal)
      .then(async (campaign) => {
        // undefined: file missing or unusable, keep what we have.
        if (signal.aborted || campaign === undefined) return;
        let next: CampaignSummary | undefined;
        if (campaign?.summaryUrl) {
          // Wait for the progress before publishing the campaign, so the
          // banner appears in its final size and never grows under a reader.
          try {
            next = await fetchCampaignSummary(campaign.summaryUrl, signal);
          } catch (error) {
            if (isAbortError(error)) throw error;
            console.warn("Could not load campaign progress:", error);
          }
        }
        if (!signal.aborted) settle(campaign, next);
      })
      .catch((error) => {
        if (!isAbortError(error)) {
          console.warn("Could not load campaign:", error);
        }
      });
  }, []);

  // Re-check the window when the campaign starts or ends while the app is
  // open. Long waits are split, as timers overflow after about 24.8 days.
  useEffect(() => {
    if (!entry) return;
    const now = Date.now();
    const boundaries = [
      entry.startsAt && parseAnnouncementDate(entry.startsAt, "start"),
      // endsAt is inclusive: the campaign is over one ms after it.
      entry.endsAt && parseAnnouncementDate(entry.endsAt, "end") + 1,
    ].filter((time): time is number => typeof time === "number" && time > now);
    if (boundaries.length === 0) return;
    const delay = Math.min(Math.min(...boundaries) - now, MAX_TIMER_MS);
    const timer = setTimeout(() => setClockTick((tick) => tick + 1), delay);
    return () => clearTimeout(timer);
  }, [entry, clockTick]);

  useEffect(() => {
    load();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      setClockTick((tick) => tick + 1);
      load();
    });
    return () => {
      subscription.remove();
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [load]);

  const value = useMemo<CampaignContextValue>(() => {
    const active =
      entry && isCampaignActive(entry, new Date()) && summary?.live !== false;
    return active
      ? { campaign: entry, summary, refresh: load }
      : { refresh: load };
    // clockTick re-evaluates the time window (see above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, summary, load, clockTick]);

  return (
    <CampaignContext.Provider value={value}>
      {children}
    </CampaignContext.Provider>
  );
};

export const useCampaign = () => useContext(CampaignContext);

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
import { isAbortError } from "#/helpers/utils/networking";
import type { CampaignEntry, CampaignSummary } from "#/types";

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
  // Bumped on foreground so startsAt/endsAt are re-checked against the clock.
  const [clockTick, setClockTick] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    fetchCampaign(signal)
      .then(async (campaign) => {
        // undefined: file missing or unusable, keep what we have.
        if (signal.aborted || campaign === undefined) return;
        setEntry((previous) => {
          if (previous?.id !== campaign?.id) setSummary(undefined);
          return campaign;
        });
        if (!campaign?.summaryUrl) return;
        const next = await fetchCampaignSummary(campaign.summaryUrl, signal);
        if (!signal.aborted && next) setSummary(next);
      })
      .catch((error) => {
        if (!isAbortError(error)) {
          console.warn("Could not load campaign:", error);
        }
      });
  }, []);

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
    // clockTick re-evaluates the time window on foreground.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, summary, load, clockTick]);

  return (
    <CampaignContext.Provider value={value}>
      {children}
    </CampaignContext.Provider>
  );
};

export const useCampaign = () => useContext(CampaignContext);

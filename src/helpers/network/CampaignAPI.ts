import Config from "#/constants/Config";
import {
  isHttpsUrlWithHost,
  isNonEmptyString,
  isPlainObject,
  parseRoute,
} from "#/helpers/network/AnnouncementsAPI";
import {
  isAnnouncementDate,
  parseAnnouncementDate,
} from "#/helpers/utils/announcements";
import { FetchError, createClient, get } from "#/helpers/utils/networking";
import type { CampaignEntry, CampaignSummary, HttpsUrl } from "#/types";

const CAMPAIGN_TIMEOUT_MS = 10_000;

/** Validates the `campaign` object; returns undefined for anything malformed. */
export const parseCampaign = (value: unknown): CampaignEntry | undefined => {
  if (!isPlainObject(value)) return undefined;
  const { id, title, actionLabel, amountPrefix, summaryUrl, startsAt, endsAt } =
    value;
  if (
    !isNonEmptyString(id) ||
    !isNonEmptyString(title) ||
    !isNonEmptyString(actionLabel)
  ) {
    return undefined;
  }
  const route = parseRoute(value.route);
  if (!route) return undefined;
  const entry: CampaignEntry = { id, title, actionLabel, route };
  if (amountPrefix !== undefined) {
    if (!isNonEmptyString(amountPrefix)) return undefined;
    entry.amountPrefix = amountPrefix;
  }
  if (summaryUrl !== undefined) {
    if (typeof summaryUrl !== "string" || !isHttpsUrlWithHost(summaryUrl)) {
      return undefined;
    }
    entry.summaryUrl = summaryUrl as HttpsUrl;
  }
  if (startsAt !== undefined) {
    if (!isAnnouncementDate(startsAt)) return undefined;
    entry.startsAt = startsAt;
  }
  if (endsAt !== undefined) {
    if (!isAnnouncementDate(endsAt)) return undefined;
    entry.endsAt = endsAt;
  }
  return entry;
};

/** Validates a crowdfunding summary; extra fields are ignored. */
export const parseCampaignSummary = (
  data: unknown,
): CampaignSummary | undefined => {
  if (!isPlainObject(data)) return undefined;
  const { goal, totalRaised, live } = data;
  if (
    typeof goal !== "number" ||
    !Number.isFinite(goal) ||
    goal <= 0 ||
    typeof totalRaised !== "number" ||
    !Number.isFinite(totalRaised) ||
    totalRaised < 0 ||
    typeof live !== "boolean"
  ) {
    return undefined;
  }
  return { goal, totalRaised, live };
};

/** Whether the campaign's `startsAt`/`endsAt` window includes `now`. */
export const isCampaignActive = (
  campaign: CampaignEntry,
  now: Date,
): boolean => {
  const time = now.getTime();
  if (
    campaign.startsAt &&
    !(time >= parseAnnouncementDate(campaign.startsAt, "start"))
  ) {
    return false;
  }
  if (
    campaign.endsAt &&
    !(time <= parseAnnouncementDate(campaign.endsAt, "end"))
  ) {
    return false;
  }
  return true;
};

/**
 * Reads the campaign from the announcements file. Resolves to `null` when the
 * file is fine but has no (valid) campaign, so a campaign can be switched off
 * by removing it; to `undefined` when no URL is configured, the file is
 * missing (404) or the document is unusable, so callers keep what they have.
 * Throws on network errors.
 */
export const fetchCampaign = async (
  signal?: AbortSignal,
): Promise<CampaignEntry | null | undefined> => {
  const url = Config.announcementsUrl;
  if (!url) return undefined;
  let data: unknown;
  try {
    data = await get<unknown>(
      createClient(url),
      url,
      { signal, silentStatuses: [404] },
      CAMPAIGN_TIMEOUT_MS,
    );
  } catch (error) {
    if (error instanceof FetchError && error.status === 404) return undefined;
    throw error;
  }
  if (!isPlainObject(data) || !Array.isArray(data.announcements)) {
    return undefined;
  }
  if (data.campaign === undefined) return null;
  const campaign = parseCampaign(data.campaign);
  if (!campaign) {
    console.warn("Ignoring malformed campaign:", data.campaign);
    return null;
  }
  return campaign;
};

/** Fetches the campaign's progress; undefined if the response is unusable. */
export const fetchCampaignSummary = async (
  url: HttpsUrl,
  signal?: AbortSignal,
): Promise<CampaignSummary | undefined> => {
  const data = await get<unknown>(
    createClient(url),
    url,
    { signal },
    CAMPAIGN_TIMEOUT_MS,
  );
  return parseCampaignSummary(data);
};

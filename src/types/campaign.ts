import type { Href } from "expo-router";

import type { HttpsUrl } from "./config";

/**
 * A running donation campaign, shown as a non-dismissible banner on the home
 * feed and the support views. Read from the optional top-level `campaign`
 * object of the announcements file (`Config.announcementsUrl`), so a campaign
 * can be started and ended without an app release — see CampaignProvider.
 */
export interface CampaignEntry {
  /** Stable id, sent with the "Campaign Tap" event. */
  id: string;
  title: string;
  actionLabel: string;
  /** In-app route, or an external `https://` URL (opened via onLinkPress). */
  route: Href;
  /** Shown in front of the amounts, e.g. "Monatlich:" for monthly pledges. */
  amountPrefix?: string;
  /** Crowdfunding summary (`{ goal, totalRaised, live }`) for the progress bar. */
  summaryUrl?: HttpsUrl;
  /** ISO 8601 date/time from which the campaign is shown. */
  startsAt?: string;
  /** ISO 8601 date/time after which the campaign is no longer shown. */
  endsAt?: string;
}

/** Progress of a campaign, from its `summaryUrl`. */
export interface CampaignSummary {
  goal: number;
  totalRaised: number;
  /** False once the crowdfunding backend has ended the campaign. */
  live: boolean;
}

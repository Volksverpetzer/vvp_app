import * as Application from "expo-application";
import { Dimensions, Platform } from "react-native";

import Config from "#/constants/Config";
import { resolveAnalyticsSite } from "#/helpers/utils/analyticsSite";
import { parseInlineMarkdown } from "#/helpers/utils/inlineMarkdown";
import { createClient, post } from "#/helpers/utils/networking";
import type { AnnouncementEntry, CampaignEntry } from "#/types";

const plausibleClient = createClient("https://plausible.io");

/**
 * Adds the UTM parameters to `resource` without breaking a query string or
 * hash it already has (a plain `?utm_source=…` suffix would turn
 * `/page?a=1` into `/page?a=1?utm_source=…`). Falls back to the primary site
 * when `resource` is not an absolute URL, so the event URL stays well-formed.
 */
const withUtmParams = (
  resource: string,
  utm_source: string,
  utm_campaign: string,
): string => {
  let url: URL;
  try {
    url = new URL(resource);
  } catch {
    url = new URL(Config.wpUrl);
  }
  url.searchParams.set("utm_source", utm_source);
  url.searchParams.set("utm_medium", "app");
  url.searchParams.set("utm_campaign", utm_campaign);
  return url.toString();
};

/**
 * Every event name the app reports to Plausible. Kept as a closed union so the
 * set of events stays a single, discoverable catalog and typos (e.g.
 * "pageview" vs "pageviews") are caught at compile time. Add new names here.
 *
 * "pageview" is Plausible's built-in page view event, so app reads count in
 * Top Pages, bounce rate etc. like website reads. App versions before this
 * sent a custom "pageviews" event instead; vvp_app_server's /proxy/stats/
 * counts both names, and Plausible can't rename past events.
 */
export type AnalyticsEvent =
  | "pageview"
  | "favorite"
  | "Share"
  | "FullRead"
  // A podcast episode played past a milestone (`progress` prop, percent).
  | "Podcast Listened"
  // Article read-aloud audio played past 90 %. Same name as the web article
  // player on audio.volksverpetzer.de, which sends it on `ended`.
  | "Audio Complete"
  | "search"
  | "Shop"
  | "Steady"
  | "Paypal"
  | "DonateConversion"
  | "Outbound Link: Click"
  | "Contact Submitted"
  | "Contact Mail Opened"
  | "Pruefpunkt View"
  | "Post Interaction"
  | "Onboarding Started"
  | "Onboarding Step"
  | "Onboarding Completed"
  | "Announcement Shown"
  | "Announcement Action"
  | "Announcement Dismissed"
  // The native store review sheet was requested (StoreRating). The store
  // decides whether it actually shows, so this counts requests, not ratings.
  | "Rating Requested"
  // Playback of an article's audio version started (AudioPlayer in the
  // article header). Same name as the web article player in
  // vvp_wp_audio_converter, which plays the same MP3s. Podcast plays go
  // through "Post Interaction" instead.
  | "Audio Play"
  // Once per screen per app session, see useScreenViewTracking.
  | "Screen View"
  // A push or local notification tapped (useNotificationObserver), once per
  // notification. The URL is the notification's link, if it has one.
  | "Notification Opened"
  // Memory game: first card turned in level 1, and each level finished
  // (`game`, `level` props). Finishing the last level is the last
  // "Game Level Completed", so Started → level 1 → level 2 is a funnel.
  | "Game Started"
  | "Game Level Completed"
  // The Apple Pay donate button tapped, before the payment sheet. Same URL
  // and props as "DonateConversion", so the two form a funnel. Named like
  // the web donation forms' event for the same step, so they add up in
  // Plausible. Was "Donate Started" in 2.5.9-beta.2.
  | "Checkout Attempted"
  // The donation campaign banner (CampaignBanner) tapped; `placement` says
  // where it was shown.
  | "Campaign Tap";

/**
 * Props that registerEvent always sets on every event. Callers must not pass
 * these keys: the base props are spread after `...properties` so they always
 * win at runtime, meaning a caller's reserved key (e.g. the OS `platform`)
 * would be silently dropped. The type guard below rejects these keys for
 * narrow literal types to surface the mistake at the call site rather than
 * letting it become a confusing no-op.
 */
type ReservedPropKey =
  | "platform"
  | "OSversion"
  | "appVersion"
  | "appBuild"
  | "buildLabel"
  | "width"
  | "source";

/**
 * Custom event properties: any keys/values, except that any reserved base-prop
 * key present in `T` is forced to `never`, making it a compile error to pass
 * one. A plain `Record & { reserved?: never }` would not work — the open index
 * signature lets the reserved key through — so the rejection is keyed off the
 * caller's inferred `T`.
 */
export type EventProps<T extends Record<string, unknown>> = T & {
  [K in Extract<keyof T, ReservedPropKey>]: never;
};

/**
 * Sends an event to Plausible Analytics
 * @param permalink - Link of the current Resource
 * @param event - Event Name
 * @param properties - Additional properties (reserved base-prop keys are rejected)
 * @param utm_campaign - UTM campaign (default: "app")
 * @param utm_source - UTM source (default: "app")
 * @returns Promise<void>
 */
const registerEvent = async <T extends Record<string, unknown>>(
  permalink: string,
  event: AnalyticsEvent,
  properties?: EventProps<T>,
  utm_campaign = "app",
  utm_source = "app",
): Promise<void> => {
  if (!Config.enableAnalytics) return;
  // Skip beta store builds so pre-release testing traffic doesn't distort the
  // real user analytics. Production builds set no buildLabel.
  if (Config.buildLabel === "beta") return;
  // Fall back to the primary site when no resource link is provided (e.g. an
  // outbound link tapped without article context), so the event URL and site
  // are always well-formed instead of "undefined?...".
  const resource = permalink || Config.wpUrl;
  const payload = {
    name: event,
    url: withUtmParams(resource, utm_source, utm_campaign),
    referrer: "de.volksverpetzer.app",
    domain: resolveAnalyticsSite(resource),
    props: {
      // Caller props are spread first so the base props below always win:
      // the EventProps type rejects reserved keys for narrow literals, but a
      // widened `Record<string, unknown>` (e.g. Sharing's `...properties`)
      // slips past the type guard, so this ordering is what actually
      // guarantees base props can never be overwritten at runtime.
      ...properties,
      // Which project sent the event: the website, crowdfunding and the
      // other sites send "website", "crowdfunding" and so on, so events
      // sent under the same name can be split in Plausible.
      source: "app",
      platform: Platform.OS,
      OSversion: Platform.Version,
      appVersion: Application?.nativeApplicationVersion,
      appBuild: Application?.nativeBuildVersion,
      // Marks non-production store builds so traffic can be segmented in Plausible.
      // Note: "beta" builds are skipped entirely above (no events sent).
      // Production builds set no buildLabel, so we default to "production" for consistency.
      buildLabel: Config.buildLabel ?? "production",
      width: Dimensions.get("window").width,
    },
  };
  try {
    await post<unknown, typeof payload>(plausibleClient, "/api/event", payload);
  } catch (error) {
    console.error(error);
  }
};

type PostPlatform = "youtube" | "tiktok" | "instagram" | "bluesky" | "podcast";
type PostAction = "play" | "open" | "swipe";

/**
 * Records a real interaction with a social post, beyond the fav and share
 * buttons that are already tracked: playing a video in the feed, or opening a
 * post. "open" is sent by the detail screens (insta/, bsky/, podcast/) when
 * the post has loaded, so it also counts opens via a link from outside the
 * app and counts nothing when the post can't be loaded. "swipe" is an
 * Instagram post swiped to another photo: once per post per app run on the
 * feed card, and once per visit on the detail screen. All such interactions
 * share one Plausible event so feed engagement can be compared across post types, broken down by the
 * `post_platform` and `action` props. The key is `post_platform` rather than
 * `platform` to avoid overwriting the OS `platform` prop set by registerEvent.
 */
const registerPostInteraction = (
  permalink: string,
  postPlatform: PostPlatform,
  action: PostAction,
): Promise<void> =>
  registerEvent(permalink, "Post Interaction", {
    post_platform: postPlatform,
    action,
  });

type AnnouncementEvent =
  "Announcement Shown" | "Announcement Action" | "Announcement Dismissed";

const ANNOUNCEMENT_TITLE_MAX_LENGTH = 80;

/**
 * Human-readable label for an announcement in Plausible, where the bare id is
 * hard to recognize: the first line of its message with the markdown
 * stripped, truncated.
 */
const announcementTitle = ({ message }: AnnouncementEntry): string => {
  const firstLine = parseInlineMarkdown(message.split("\n")[0])
    .map((token) => token.content)
    .join("")
    .trim();
  return firstLine.length > ANNOUNCEMENT_TITLE_MAX_LENGTH
    ? `${firstLine.slice(0, ANNOUNCEMENT_TITLE_MAX_LENGTH - 1).trimEnd()}…`
    : firstLine;
};

/**
 * Records the lifecycle of an in-feed announcement card (see
 * useAnnouncements): shown, its action taken (button or an inline
 * link), or dismissed via "Alles klar!". Separate event names (rather than one
 * event with an action prop) so each can be a Plausible goal and Shown →
 * Action can be a funnel. `announcement_id` is the stable key to break them
 * down by; `announcement_title` makes the card recognizable in the dashboard.
 * `trigger` (not `source`, which says which project sent the event) tells
 * the button from an inline link.
 */
const registerAnnouncementEvent = (
  event: AnnouncementEvent,
  announcement: AnnouncementEntry,
  properties: { trigger?: "button" | "link" } = {},
): Promise<void> =>
  registerEvent("", event, {
    announcement_id: announcement.id,
    announcement_title: announcementTitle(announcement),
    ...properties,
  });

/**
 * Records a tap on the donation campaign banner. `placement` (not `source`,
 * a reserved base prop) is where it was shown: the home feed or a support view.
 */
const registerCampaignTap = (
  campaign: CampaignEntry,
  placement: "feed" | "support",
): Promise<void> =>
  registerEvent("", "Campaign Tap", { campaign_id: campaign.id, placement });

export {
  announcementTitle,
  registerCampaignTap,
  registerAnnouncementEvent,
  registerEvent,
  registerPostInteraction,
};

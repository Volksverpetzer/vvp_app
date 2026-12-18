# Campaign banner & clearer donate entry — design

## Why

Reader feedback: during the Christmas campaign (xmas2026, until 31.12.) the campaign is hard to reach from the app. The one-time announcement card disappears for good once dismissed, and the blue heart in the header doesn't say "donate". Goal: show a running campaign prominently and permanently, and make the general path to donating obvious. Ship in a store release before Christmas (production builds have OTA updates disabled).

## Goals / non-goals

- Goal: non-dismissible campaign banner with live progress bar on the home feed while a campaign runs.
- Goal: header heart becomes a labelled "Spenden" button; during a campaign it opens the campaign page.
- Goal: the support screen shows the active campaign on top.
- Goal: campaigns are controlled remotely (no release for the next campaign).
- Non-goal: the web version of the app (CORS on the crowdfunding API is not changed).
- Non-goal: Mimikama campaigns (no `campaign` entry → unchanged behaviour).
- Anti-goal: banner shoving down posts someone is reading; broken/empty UI when the summary API fails.

## Approaches

1. **Remote `campaign` entry in the existing announcements JSON** (picked): reuses fetch, caching, foreground refresh and date validation of announcements; one file to edit per campaign.
2. Hard-code the xmas2026 campaign in the app: fastest, but every campaign needs a release and it can't be switched off remotely.
3. Separate campaign JSON on Bunny: cleaner separation, but duplicates the fetch/cache machinery for no gain.

## Design

- `announcements/*.json` gets an optional top-level `campaign`: `{ id, title, actionLabel, route, summaryUrl, startsAt?, endsAt? }`, validated like announcements (`route` same rules; `summaryUrl` must be https). Invalid → no campaign, announcements unaffected.
- Summary from `summaryUrl` (`{ goal, totalRaised, live }`), fetched when the feed opens, on foreground and pull-to-refresh. Failure → banner without bar. `live: false` or past `endsAt` → no campaign anywhere.
- Banner: under the search on the home feed, not dismissible: title, progress bar + "24.208 € von 35.000 €", button → `route`.
- Header heart → "♥ Spenden" pill with accessibility label; campaign active → `route`, else `/support`.
- Support screen: campaign banner above the payment options.
- Plausible: "Campaign Tap" event with props `campaign` and `source` (`banner` | `header` | `support`).

## Left to the builder

Exact styling within the Ui* design system, file layout, test granularity.

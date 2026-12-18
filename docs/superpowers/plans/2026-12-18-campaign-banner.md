# Campaign Banner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a running donation campaign as a non-dismissible banner with live progress on the home feed and support views, and turn the header heart into a labelled "Spenden" button that opens the campaign while one runs.

**Architecture:** An optional `campaign` object in the existing announcements JSON is parsed by a new `CampaignAPI`; a root `CampaignProvider` fetches it plus the crowdfunding summary (mount, foreground, `refresh()`) and exposes the active campaign. `CampaignBanner` and `AnimatedHeader` read the context.

**Tech Stack:** React Native / Expo Router, TypeScript, Jest + RNTL.

**Spec:** `docs/superpowers/specs/2026-12-18-campaign-banner-design.md`

## Global Constraints

- Summary endpoint shape: `{ goal: number, totalRaised: number, live: boolean, … }`; xmas2026 URL `https://crowdfunding.volksverpetzer.de/api/campaign-summary?campaign=xmas2026`.
- Amount copy: `"24.208 € von 35.000 €"` (German thousands dot, no decimals).
- Header button copy: `"Spenden"`; accessibilityLabel `"Spenden"`.
- Analytics event `"Campaign Tap"`, props `campaign_id`, `placement` (`"banner" | "header" | "support"`) — `source` is a reserved prop key.
- Mimikama has no `campaign` entry → behaviour unchanged. Web version out of scope.
- Older app versions ignore the new top-level key (parseAnnouncements only reads `announcements`).

## Review Focus

- Summary fetch fails / returns garbage → banner still shows, without bar (CampaignBanner test).
- `live: false` → no banner, header goes to `/support` (provider test).
- `endsAt` passes while the app is open → hidden after next foreground (provider re-checks clock on foreground).
- `totalRaised > goal` → bar clamps to 100 % (banner test).
- Campaign arrives while the feed is scrolled down → not inserted until back at top (Feed gating, same `canInsert` as announcements).

---

### Task 1: Parse campaign entry and summary

**Files:** Create `src/types/campaign.ts`, `src/helpers/network/CampaignAPI.ts`; modify `src/helpers/network/AnnouncementsAPI.ts` (export `parseRoute`, `isHttpsUrlWithHost`), `src/types/index.ts`; test `__tests__/helpers/Networking/CampaignAPI.test.ts`.

**Produces:**

- `interface CampaignEntry { id: string; title: string; actionLabel: string; route: Href; summaryUrl?: HttpsUrl; startsAt?: string; endsAt?: string }`
- `interface CampaignSummary { goal: number; totalRaised: number; live: boolean }`
- `parseCampaign(data: unknown): CampaignEntry | undefined`
- `parseCampaignSummary(data: unknown): CampaignSummary | undefined`
- `fetchCampaign(signal?): Promise<CampaignEntry | null | undefined>` — `null` = document fine, no campaign; `undefined` = unusable/404.
- `fetchCampaignSummary(url: HttpsUrl, signal?): Promise<CampaignSummary | undefined>`
- `isCampaignActive(c: CampaignEntry, now: Date): boolean` (startsAt/endsAt via `parseAnnouncementDate`).

- [ ] Tests: valid entry kept; missing id/title/actionLabel/route → undefined; bad route (`javascript:`) → undefined; non-https summaryUrl → undefined; bad dates → undefined; summary needs finite `goal > 0`, finite `totalRaised >= 0`, boolean `live`; `fetchCampaign` returns `null` for `{announcements: []}`, `undefined` for 404; active window checks.
- [ ] Run `pnpm test -- __tests__/helpers/Networking/CampaignAPI.test.ts` → FAIL, implement, → PASS. Commit.

### Task 2: CampaignProvider + Campaign Tap analytics

**Files:** Create `src/helpers/provider/CampaignProvider.tsx`; modify `src/app/_layout.tsx`, `src/helpers/network/Analytics.ts`; test `__tests__/helpers/CampaignProvider.test.tsx`.

**Produces:** `CampaignContext` / `useCampaign(): { campaign?: CampaignEntry; summary?: CampaignSummary; refresh: () => void }` — `campaign` only when active and `summary?.live !== false`. `registerCampaignTap(campaign: CampaignEntry, placement: "banner" | "header" | "support")`; `openCampaign(campaign, router, placement)` (logs + opens https via `onLinkPress`, else `router.push`).

- [ ] Tests: provides campaign after fetch; hides on `live: false`; hides once `endsAt` passed after foreground; summary failure keeps campaign. Run → FAIL, implement, → PASS. Commit.

### Task 3: CampaignBanner + Feed + Support

**Files:** Create `src/components/posts/CampaignBanner.tsx`; modify `src/screens/Home/components/Feed.tsx` (render above AnnouncementCard when `showAnnouncements`, gated like announcements; `onRefresh` also calls campaign `refresh`), `src/components/views/Support.tsx` (banner on top, placement `"support"`); test `__tests__/components/posts/CampaignBanner.test.tsx`.

- [ ] Tests: renders title, `"24.208 € von 35.000 €"`, progressbar with `accessibilityValue {min 0, max 100, now 69}`; clamps at 100; no bar without summary; renders nothing without campaign; button calls `openCampaign` with placement. FAIL → implement → PASS. Commit.

### Task 4: Header "Spenden" pill

**Files:** modify `src/components/animations/AnimatedHeader.tsx`; test `__tests__/components/animations/AnimatedHeader.test.tsx`.

- [ ] Tests: pill labelled "Spenden" present; press without campaign → `router.push("/support")`; with campaign → `openCampaign(..., "header")`; `hideSupportHeart` hides it. FAIL → implement → PASS. Commit.

### Task 5: Content + docs + verification

- [ ] Add `campaign` to `announcements/volksverpetzer.json` (id `xmas2026`, title, actionLabel `"Jetzt unterstützen"`, route `https://volksverpetzer.de/weihnachten/`, summaryUrl, endsAt `2026-12-31T23:59:59+01:00`); document the field in `.claude/CLAUDE.md` "Announcement Cards".
- [ ] `pnpm lint:fix && pnpm check && pnpm test` all green; check banner + pill in iOS simulator (light/dark, large font). Commit.

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development
pnpm start            # Start Expo dev server
pnpm ios              # Run on iOS simulator
pnpm android          # Run on Android emulator

# Lint & Type Checking
pnpm lint             # ESLint
pnpm lint:fix         # ESLint + Prettier autofix
pnpm check:ts         # TypeScript type check (no emit)
pnpm check            # Both type check and spell check

# Tests
pnpm test             # Jest (all tests)
pnpm test -- --testPathPattern=IframeRenderer  # Run single test file (by pattern)
pnpm test -- path/to/test.test.ts  # Run a single test file by path (Jest)

# EAS Builds
pnpm android:local    # Local APK build
pnpm android:submit   # Build + submit to store

# F-Droid / FOSS build (run prepare:fdroid first to exclude proprietary modules from autolinking)
pnpm prepare:fdroid && BUILD_FOSS_ONLY=true npx expo prebuild --platform android --no-install
```

## Architecture

**Volksverpetzer** is a German fact-checking news aggregator app (React Native 0.83 / Expo 55, TypeScript). It supports two app variants: Volksverpetzer and Mimikama, selected via `APP` env var in `app.config.ts`.

### Directory Structure

```
src/
├── app/              # Expo Router file-based routes
│   ├── (tabs)/       # Bottom tab screens (home, personal, action, contact, settings)
│   ├── [category]/   # Dynamic article routes
│   ├── game/         # Quiz game screens
│   ├── bsky/, insta/ # Social media detail screens
│   └── _layout.tsx   # Root layout — wraps all providers
├── components/       # Shared UI components
├── screens/          # Full-screen feature implementations
│   └── Home/fetchers/  # Per-feed data fetchers
├── helpers/
│   ├── Stores/       # AsyncStorage persistence layer
│   ├── network/      # Axios API clients (ServerAPI.ts, WordPressAPI.ts)
│   ├── provider/     # React Context providers
│   └── utils/        # Shared utilities
├── hooks/            # Custom React hooks
├── constants/        # Colors and app-wide constants
└── types/            # Shared TypeScript type definitions
__tests__/            # Jest tests mirroring src/ structure
config/               # Per-variant config (volksverpetzer.config, mimikama.config)
plugins/              # Custom Expo config plugins
```

### State Management

Context API + AsyncStorage — no Redux or Zustand.

- `SettingsProvider` — user content/advanced settings, auto-synced to AsyncStorage
- `BadgeProvider` — tab badge counts, persisted via `BadgeStore`
- Stores in `src/helpers/Stores/*` are plain objects that call `BaseStore.*` helpers around `@react-native-async-storage/async-storage`
  - Implementation lives in `src/helpers/Storage.ts`, which exports the helper used by `src/helpers/Stores/*`.

### Navigation

Expo Router with file-based routing. Bottom tabs defined in `src/app/(tabs)/`. Dynamic routes like `/[category]/[slug]` handle article detail pages. Deep link / share intent handled via `src/app/handle-share.tsx`.

### Network Layer

- `src/helpers/utils/networking.ts` — `createClient(baseURL)` factory, `fetchWithTimeout()`, typed `get<T>()` / `post<T, D>()` wrappers, custom User-Agent header
- `src/helpers/network/ServerAPI.ts` — all backend endpoints (feeds, reporting, search, payments, notifications)
- `src/helpers/network/WordPressAPI.ts` — WordPress REST API for articles
- Home feed data is fetched by individual fetchers in `src/screens/Home/fetchers/`, each returning normalized `Post` objects

### Path Aliases

Defined in `babel.config.cts` and `tsconfig.json`:

- `#/*` → `src/*`
- `#assets/*` → `assets/*`
- `#tests/*` → `__tests__/*`

## Git Safety

- **Never `git push` directly to `main` or `prerelease`.** These are the shared trunk/release branches — pushing to them bypasses review entirely.
- **On an existing feature/bugfix branch (open PR or not), committing and pushing is fine when the changes are related to that branch's purpose** (e.g. addressing review comments on its own PR, fixing a bug the branch introduced) **or when explicitly asked.** Don't push unrelated changes onto someone else's feature branch without asking first.
- **Never merge or close a PR without asking the user first, per action.** A task description that implies the end result ("bump these packages and pick up dependabot PRs", "prep the release") is not standing authorization to merge — do the work, then get an explicit yes before running `gh pr merge`.
- Violated on 2026-08-31: pushed directly to `prerelease` while bumping deps; the user had to force-push it back to undo it. The rule above reflects the corrected, narrower scope after that incident.

## Quick PR checklist for agents

- Run lint and autofix locally: `pnpm lint:fix`
- Run type checks and spelling: `pnpm check`
- Run tests or targeted tests: `pnpm test -- path/to/changed.test.ts`
- Ensure no secret files are added (CI runs Gitleaks); do not commit new `google-services.json` files.

## Announcement Cards

The one-time cards at the top of the home feed are **not in the app code**. They come from one JSON file per variant on the Bunny `vvpapps` storage zone (`announcementsUrl` in `config/*.config.ts`):

- Volksverpetzer: `https://vvpapps.b-cdn.net/announcements/volksverpetzer.json`
- Mimikama: `https://vvpapps.b-cdn.net/announcements/mimikama.json`

Copies of both files are kept in `announcements/` in this repo. To add or remove a card, edit the copy here, upload it to Bunny under the same path, and **purge the Bunny cache** for it. Keep the two in sync: the app only ever reads the Bunny file. No release is needed. The app fetches the file when the home feed opens, when the app returns to the foreground and on pull-to-refresh, and caches the last good copy. If the fetch fails, it keeps using that copy. A new card never pushes down posts someone is reading: if it arrives while the feed is scrolled down, it appears once the feed is back at the top.

```json
{
  "announcements": [
    {
      "id": "grimme-preis-voting-2026-10",
      "message": "**Wir sind nominiert!** Stimm jetzt [hier](https://example.org) ab.",
      "actionLabel": "Abstimmen",
      "route": "https://example.org/vote",
      "minAppVersion": "4.3.0",
      "startsAt": "2026-10-01T00:00:00+02:00",
      "endsAt": "2026-10-31T23:59:59+01:00"
    }
  ]
}
```

- `id`, `message`, `actionLabel` and `route` are required. `minAppVersion`, `startsAt` and `endsAt` are optional.
- `startsAt` / `endsAt` take a date-time with offset (`"2026-10-01T00:00:00+02:00"`) or a plain date (`"2026-10-31"`, read in the device's time zone: from the start of that day for `startsAt`, to the end of that day for `endsAt`). Any other format, e.g. `"31.10.2026"` or a time without offset, makes the entry invalid.
- `id` is the permanent dismissal key: **never reuse one**, and don't change it on a live card, or users who dismissed it see it again.
- `message` supports inline `**bold**`, `*italic*` and `[text](https://…)`.
- `route` is an `https://` URL, an in-app path (`"/settings"`), or `{ "pathname": "/(tabs)/contact", "params": { "category": "app_feedback" } }`.
- Only the first entry that is not dismissed and currently active is shown, in list order. Put a time-limited card first.
- The app skips a malformed entry and still shows the others. If the whole document is invalid, every entry in it is invalid, the file is missing (404) or the fetch fails, the cached list stays in use. Without a cache, no cards are shown.
- Use `minAppVersion` when a card points to a feature or route that older builds don't have.
- To remove every card, publish `{ "announcements": [] }`. Deleting the file would leave the cached cards showing.

### Donation campaign banner

The same file can carry one optional top-level `campaign` (from app version 2.6.1 on; older builds ignore it). While it is active, the home feed shows a banner that can't be dismissed: title, progress bar and button. The "Unterstützen" view (also the footer under every article) shows only a magenta "Spende für unsere Kampagne" button to the campaign page. The header heart beats with or without a campaign. It stays still with the system's "Reduce motion" setting, pauses while its screen is not in view, and isn't shown on screens that set `hideSupportHeart`.

```json
{
  "campaign": {
    "id": "xmas2026",
    "title": "Hilf uns, 2027 weiterzumachen",
    "actionLabel": "Jetzt unterstützen",
    "route": "https://volksverpetzer.de/weihnachten/",
    "amountPrefix": "Monatlich:",
    "summaryUrl": "https://crowdfunding.volksverpetzer.de/api/campaign-summary?campaign=xmas2026",
    "endsAt": "2026-12-31T23:59:59+01:00"
  },
  "announcements": []
}
```

- `id`, `title`, `actionLabel` and `route` are required. `route` follows the card rules. `amountPrefix`, `summaryUrl` (https), `startsAt` and `endsAt` (same formats as cards) are optional.
- `amountPrefix` goes in front of the amounts ("Monatlich: 24.208 € von 35.000 €"). Set it when the goal counts monthly pledges, as for xmas2026.
- `summaryUrl` points at the crowdfunding summary (`{ goal, totalRaised, live }`). Without it, or if it can't be loaded, the banner shows without a progress bar. Once it reports `live: false`, the campaign disappears.
- To end a campaign early, remove `campaign` from the file (and purge the cache), together with any card for the same page: once the campaign is off, versions with the banner show that card again. A malformed `campaign` also switches it off, so check the banner after every upload.
- After `endsAt` the banner disappears on its own, but remove `campaign` from the file anyway: as long as it is there, every app start still loads its `summaryUrl`.
- While a campaign is shown, app versions with the banner hide announcement cards whose `route` is the campaign's `route` (a trailing slash doesn't matter), so the banner and a card for the same page don't stack. Older versions still show such a card, so it can stay in the file for them.
- The campaign is not cached: offline, no banner is shown.
- Taps are recorded in Plausible as "Campaign Tap" with `campaign_id` and `placement` (`feed` or `support`). `support` covers both the "Unterstützen" screen and the box under every article.

## Creating a New Release

When bumping the app version for a new release, update **both** fields in `package.json`:

```json
{
  "version": "X.Y.Z",
  "versionCode": 2607311
}
```

**`versionCode`** must be a unique integer that is strictly greater than the previous one. The fdroid bot reads both fields from `package.json` via the `UpdateCheckData` directive in the metadata file. If `versionCode` is missing or not incremented, fdroid will not detect the new release.

The convention is the date-based `YYMMDDN` — e.g. `2607311` for the first release on 2026-07-31. **Always use the current date**: when preparing the changelog for a merge onto `prerelease`, bump `versionCode` to today even if an unreleased, older-dated code is already committed (rename the fastlane changelog files to match, then re-run `pnpm prepare:changelog`).

After updating `package.json`, write the release notes and regenerate the in-app changelog:

1. Create `fastlane/metadata/android/de-DE/changelogs/{versionCode}.txt` with the German release notes
2. Run `pnpm prepare:changelog` — copies to `en-US` (kept as-is if an English translation already exists) and regenerates `src/constants/Changelog.ts`
   - For a release with only small/technical changes, run `pnpm prepare:changelog --no-dialog` instead: the store notes are written as usual, but the in-app "Was ist neu?" dialog does not open for this version. The flag isn't remembered, so pass it again on every re-run.
   - The in-app notes are per variant: Mimikama's come from `fastlane/mimikama/metadata/android/de-DE/changelogs/{versionCode}.txt` (see "Releasing Mimikama"), so create that file first too. Without it Mimikama shows no in-app dialog for this version.
3. Commit all three files before triggering the EAS build

> Note: EAS uses `appVersionSource: "remote"` with `autoIncrement`, so the actual APK versionCode is managed by EAS independently of `package.json`. The `Changelog.versionCode` in `Changelog.ts` uses the `package.json` value as a monotonic release marker for the in-app "what's new" check — this is intentional and correct.

**F-Droid requires no manual step.** The bot reads `version`/`versionCode` from `package.json` and updates `metadata/de.volksverpetzer.app.yml` in the separate `fdroiddata` repository on its own. Only edit that repository if a bot build **fails** (then add a `Builds:` entry and update `CurrentVersion`/`CurrentVersionCode` by hand).

> Note: F-Droid build failures are not reported to us. If a release doesn't appear on F-Droid after a few days, check https://monitor.f-droid.org/builds.

### AltStore (iOS sideload)

iOS is also distributed via [AltStore](https://altstore.io/) as an alternative distribution channel (sideloading outside the App Store). This step is **production-only** and **manual — it cannot be CI-triggered**, because the ADP ID only exists after Apple notarizes the build and must be copied by hand.

1. Wait until Apple has **notarized** the iOS build for the alternative distribution channel.
2. Copy the **ADP ID** ("Paket-ID des alternativen Vertriebswegs") from App Store Connect: `Vertrieb → Allgemein → Verlauf → Paket-ID des alternativen Vertriebswegs`.
3. In the separate [`AltStoreScript`](https://github.com/Volksverpetzer/AltStoreScript) repo, run `./run_adp.sh <ADPID>` locally. It uploads the package to the Bunny `vvpapps` storage zone and prepends the new version to `source.json`.
4. Confirm the new version appears at `https://vvpapps.b-cdn.net/source.json` (purge the Bunny cache for that file if it's stale). Users subscribe to this `source.json` URL in their AltStore.

### Releasing Mimikama

Mimikama releases are cut by tag, independently of VVP's: push `mimikama-vX.Y.Z` on the commit to release (`.github/workflows/expo-release-mimikama.yml`). It builds both platforms with the `mimikama` profile (EAS auto-submit → Play internal track / TestFlight) and then pushes the Play listing texts and release notes from `fastlane/mimikama/metadata/android` (Google Play only; the App Store listing stays manual).

Before tagging, add the German release notes as `fastlane/mimikama/metadata/android/de-DE/changelogs/{versionCode}.txt` (same `package.json` versionCode as VVP, max 500 characters) — the metadata job fails without it. Note that the first push replaces the live listing with the texts in that folder, so edit the texts there (title ≤30, short ≤80, full ≤4000 characters), not in the Play Console.

Mimikama betas are opt-in too, to save EAS build time: a VVP beta tag (`X.Y.Z-beta.N`) builds only VVP. To also send Mimikama to testers, push `mimikama-X.Y.Z-beta.N` (no `v`) on the same commit (`.github/workflows/expo-release-mimikama-beta.yml`, `mimikama-beta` profile → Play internal track / TestFlight, `preview` update channel).

### Code Style

- Arrow functions, 2-space indent, Prettier with sorted imports (enforced by lint-staged on commit)
- PascalCase for components, camelCase for hooks/utils
- TypeScript non-strict (no `strict: true`); avoid adding `any` types
- Pre-commit hooks via Husky run Prettier formatting automatically (lint-staged)

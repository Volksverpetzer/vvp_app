# Instagram Reels in the home feed — design

Date: 2026-12-08 · Repos: `vvp_app` (this one) and `vvp_app_server`

## Intent

Show the Instagram Reels of our accounts (Volksverpetzer, Prüfpunkt) in the home feed, playing natively in the app. Today every Instagram `VIDEO` post is dropped (`src/screens/Home/fetchers/InstagramFetcher.ts`), so a growing part of what the accounts publish never reaches app users.

Why this way: the video must come from our own infrastructure (Bunny), not from Meta's CDN, so that users' devices don't contact Meta when they watch. Native playback (expo-video) instead of Instagram's embed page avoids Instagram's UI, login walls and tracking scripts.

## Goals

- Reels from every configured Instagram feed appear in the home feed, sorted by date with the other posts.
- A Reel card shows the cover image with a play button; tapping plays the video inline with sound and native controls (incl. fullscreen).
- The video file is served from Bunny (new `vvp-video` storage zone, served through its own pull zone), with range requests, and the link does not expire. Favorites of a Reel keep working.
- The Instagram detail screen (`/insta/[post_id]`) plays the Reel instead of showing images.
- Works in the Volksverpetzer app, including the F-Droid build.

## Non-goals

- A "straight to Meta" fallback mode. If Bunny costs turn out too high, that will be built later and shipped with an app release.
- Autoplay in the feed (also not muted).
- YouTube Shorts, any change to TikTok or the YouTube card.
- Deleting old files from storage. Volume is small (a few Reels a week × ~10–30 MB); revisit if it grows.
- Transcoding, HLS or multiple qualities: the MP4 Instagram gives us is served as-is.
- The old meme feed (`reddit` key): its server endpoint was removed, nothing to do there.
- Mimikama: it won't get Instagram (or Bluesky etc.) in the foreseeable future. Its server leaves the video env vars unset; the shared app code must simply not break there.

## Anti-goals (would be a failure even if it works)

- The app requesting video bytes or the video link from Meta's servers.
- Bunny bandwidth spent on videos nobody started: no preloading, the player is only created after the tap.
- The Instagram feed endpoint getting noticeably slower or failing because of video uploads.
- A Reel card that can't play (shown without a working video URL).

## Constraints

- The API runs on Scaleway serverless containers behind Bunny pull zone `vvp-app-api`; requests have time and memory limits. Never hold a whole MP4 in memory.
- The server's image proxy (`resolve_media_url`) caches full bodies in the Django cache and has no range support: videos must not go through it.
- Instagram's `media_url` for a video is a signed `fbcdn` link that expires; it is only good for the server to download from, right after fetching the feed.
- expo-video is a native module: needs a store release (not an OTA update). Server changes ship first; app versions before this release already drop `VIDEO`, so a new field is harmless to them.

## Approaches considered

1. **Instagram embed in a WebView** (like the TikTok card). No server work, but shows Instagram's UI, can hit login walls, and loads Meta's scripts on the device. Rejected for privacy and UX.
2. **Stream through the API**: the media endpoint relays the MP4 from Meta with range passthrough, Bunny caches at the edge. Every cache miss pushes the full file through a serverless container; the source link expires so cached copies can go stale. Rejected.
3. **Mirror into Bunny Storage** — **chosen**. The server copies each new Reel's MP4 once into a Bunny storage zone and hands the app a stable `b-cdn.net` link. Bunny serves it with range support, links never expire, Scaleway handles each file once.

## Design

### Server (`vvp_app_server`)

- **Mirroring on feed build.** In `instaFeed` (and `instaById`), for each post with `media_type == "VIDEO"`:
  - If already mirrored, add `video_url` = `<video pull zone URL>/reels/<account>/<post_id>.mp4`.
  - If not, download the raw `media_url` from Meta (streamed) and upload it (streamed) to Bunny Storage at `reels/<account>/<post_id>.mp4` (`PUT https://<storage-endpoint>/<zone>/<path>` with the storage zone's `AccessKey`). On success record it and add `video_url`; on failure leave `video_url` out (the app hides the post) and try again on the next feed build.
  - Must run before `replace_media_urls_for_posts` rewrites `media_url` into a proxy link.
- **Record of mirrored Reels**: a small Django model (`account`, `post_id`, `path`, `created_at`, unique on account+post_id), visible in the admin. Not a HEAD request to the CDN (Bunny could cache a 404).
- **Time budget**: at most a few uploads per request (builder picks the number/timeout so the request stays well within the container's limits); the rest are picked up by the next build. The feed response is cached 10 minutes, so new Reels appear within one or two cache periods.
- **Storage**: a new Bunny storage zone `vvp-video`, used only for Reels, with its own pull zone in front (hostname e.g. `vvp-video.b-cdn.net`, decided when creating it). Keeps video traffic and costs separate from `vvpapps`.
- **Config**: storage zone name, storage endpoint (region host), access key and the pull zone's public base URL as env vars. If they're not set, the server mirrors nothing and adds no `video_url`, so Reels stay hidden. No `INSTA_VIDEO_MODE` switch.
- `thumbnail_url` keeps going through the existing image proxy as today.

### App (`vvp_app`)

- **Dependency**: `npx expo install expo-video`. Check the F-Droid prepare step and the dependency licence list still pass.
- **Types**: `InstaPostProperties` gets `video_url?: HttpsUrl`.
- **Fetcher**: `displayablePosts` keeps `IMAGE`, `CAROUSEL_ALBUM`, and `VIDEO` posts that have a `video_url`. Reels map to a new `InstaReelCard`; other posts to `InstaPostCard` as today.
- **`InstaReelCard`** (new, `src/components/posts/insta/`):
  - Before tap: `thumbnail_url` in a portrait frame (9:16, height capped like the TikTok card so it doesn't fill the screen), play icon, a "Video" badge as on the YouTube card.
  - On tap: create the player (`useVideoPlayer` with `video_url`) only now, show `VideoView` with native controls and fullscreen, start playing with sound. Register `registerPostInteraction(<insta link>, "instagram", "play")`.
  - Pause when the card leaves the viewport and when its screen loses focus; release on unmount. The feed's `inView` only ever turns true (it drives lazy loading), so `Feed` publishes the posts currently on screen to `src/helpers/feedVisibility.ts` (`publishVisiblePosts(listKey, ids)`, cleared on unmount); the player subscribes with its `postId` and pauses on a visible → hidden change. Lists that don't publish (the favorites ScrollView) only pause on blur/unmount.
  - Below the video: caption excerpt and "mehr" → `/insta/[id]`, same as `InstaPostCard`. Store the post via `ContentStore.setStoredInstaPost` as `InstaPostCard` does, so the detail screen and favorites have it.
- **Detail screen**: `InstaPostDetail` renders the same player instead of `InstaPostImage` when the post has `video_url`.
- **Accessibility**: German labels/hints for the play button and player, matching the existing cards.
- **Tests**: fetcher filtering (video with/without `video_url`), card renders cover and switches to the player on press, detail screen picks the player.

### Rollout

1. Server PR: model + migration, mirroring, `vvp-video` storage + pull zone created, env vars set on prod and staging, deployed. Verify a Reel's `video_url` plays in a browser and supports range (`curl -r 0-99 -I`).
2. App PR on `feature/insta-reels`: shipped with the next store release (changelog entry).
3. Watch Bunny bandwidth for the `vvp-video` zones after release.

## Left to the builder

- Exact upload limit per request and timeouts; streaming implementation.
- Storage region of the new `vvp-video` zone (pick when creating it; the storage endpoint host follows from it).
- Card height cap and badge wording, within the look of the existing cards.
- Whether the shared player lives in one component used by card and detail screen.

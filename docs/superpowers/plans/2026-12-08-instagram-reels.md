# Instagram Reels in the home feed — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show Instagram Reels (Volksverpetzer, Prüfpunkt) in the home feed, playing natively from our own Bunny `vvp-video` zone.

**Architecture:** The server copies each new Reel's MP4 once into Bunny Storage while building the Instagram feed, records it in a DB table, and adds a stable `video_url` to the post. The app keeps `VIDEO` posts that have a `video_url`, shows them in a new `InstaReelCard` (cover + play button), and only creates an expo-video player after the tap.

**Tech Stack:** Django + requests (server, `manage.py test`), React Native / Expo 58 + expo-video + Jest (app).

**Spec:** `docs/superpowers/specs/2026-12-08-instagram-reels-design.md`

## Global Constraints

- Server work in `/Users/veeck/Projekte/vvp/vvp_app_server` on a new branch `feature/insta-reels` off `main`; app work in this repo on `feature/insta-reels`. Never push to `main`/`prerelease`.
- Storage zone `vvp-video`, file path `reels/<account>/<post_id>.mp4`.
- Env vars (server): `BUNNY_VIDEO_STORAGE_ZONE`, `BUNNY_VIDEO_STORAGE_HOST` (e.g. `storage.bunnycdn.com`), `BUNNY_VIDEO_STORAGE_KEY`, `BUNNY_VIDEO_PUBLIC_URL` (e.g. `https://vvp-video.b-cdn.net`, no trailing slash). If any is unset: no mirroring, no `video_url`.
- No Meta fallback mode, no autoplay, no preloading: the player (and any request to Bunny for the video) exists only after the user taps.
- Never hold a whole MP4 in memory on the server: stream download → upload.
- At most `MAX_REEL_UPLOADS_PER_REQUEST = 3` uploads per feed request.
- Mimikama: no work; shared app code must not break there.
- UI copy in German, matching existing cards.
- After each app task: `pnpm lint`, `pnpm check:ts`, targeted `pnpm test -- <file>`. After each server task: `uv run python manage.py test proxycache`.

## Review Focus

1. Upload fails midway (Meta link 403/expired, Bunny 5xx, timeout) → no DB record, post has no `video_url`, retried on the next feed build; the feed response itself still returns 200.
2. Env vars unset (Mimikama, local dev, CI) → zero outgoing requests to Meta video or Bunny; `VIDEO` posts lack `video_url`; app hides them.
3. Reel already mirrored → no download/upload on later builds, `video_url` comes from the DB record.
4. Playing Reel scrolls out of view → player pauses (via `feedVisibility`, see Task 4).
5. Reel without `thumbnail_url` → card still renders (corporate-colour background + play button), no crash.

---

## Server (`vvp_app_server`)

### Task 1: `MirroredReel` model

**Files:**

- Modify: `proxycache/models.py`, `proxycache/admin.py`
- Create: `proxycache/migrations/0003_mirroredreel.py` (via `makemigrations`)
- Test: `proxycache/tests.py`

**Interfaces:**

- Produces: `MirroredReel(account: CharField(100), post_id: CharField(100), path: CharField(255), created_at: DateTimeField(auto_now_add))`, `UniqueConstraint(fields=["account", "post_id"], name="unique_mirrored_reel")`; registered in admin with `list_display = ("account", "post_id", "created_at")`, read-only.

- [ ] **Step 1:** `git switch -c feature/insta-reels` in the server repo.
- [ ] **Step 2: Write the failing test** `test_mirrored_reel_unique_per_account`: creating `("volksverpetzer", "1")` twice raises `IntegrityError`; `("pruefpunkt", "1")` succeeds.
- [ ] **Step 3:** Run `uv run python manage.py test proxycache.tests.ProxyTest.test_mirrored_reel_unique_per_account` → FAIL (import error).
- [ ] **Step 4:** Add model + admin, run `uv run python manage.py makemigrations proxycache`.
- [ ] **Step 5:** Run the test → PASS.
- [ ] **Step 6:** Commit `Add MirroredReel model for Reels copied to Bunny`.

### Task 2: Bunny video storage service

**Files:**

- Create: `proxycache/services/video_storage.py`
- Test: `proxycache/tests.py` (new `class VideoStorageTest(TestCase)`)

**Interfaces:**

- Produces:
  - `video_storage_configured() -> bool` — all four env vars non-empty (after `.strip()`).
  - `reel_path(account: str, post_id: str) -> str` → `"reels/<account>/<post_id>.mp4"` (both parts `urllib.parse.quote(..., safe="")`).
  - `reel_public_url(path: str) -> str` → `f"{BUNNY_VIDEO_PUBLIC_URL}/{path}"`.
  - `upload_reel(source_url: str, path: str) -> bool` — `requests.get(source_url, stream=True, timeout=(5, 30))`, then `requests.put(f"https://{HOST}/{ZONE}/{path}", data=<response.iter_content(1 MiB)>, headers={"AccessKey": KEY, "Content-Type": "video/mp4"}, timeout=(5, 120))`. Returns `True` only on 2xx from both; any `RequestException` or non-2xx → `False` (log a warning without the key or signed URL query).

- [ ] **Step 1: Write failing tests** (patch `proxycache.services.video_storage.requests`, set env with `patch.dict(os.environ, …)`):
  - `test_configured_false_when_any_env_missing` / `test_configured_true_when_all_set`.
  - `test_reel_path_and_url`: `reel_path("pruefpunkt", "179")` == `"reels/pruefpunkt/179.mp4"`; public URL `"https://vvp-video.b-cdn.net/reels/pruefpunkt/179.mp4"`.
  - `test_upload_streams_to_bunny`: `get` called with `stream=True`; `put` URL `"https://storage.bunnycdn.com/vvp-video/reels/pruefpunkt/179.mp4"`, header `AccessKey` set, `data` is not `bytes`; returns `True`.
  - `test_upload_returns_false_on_source_error` (get raises `RequestException`, `put` never called) and `test_upload_returns_false_on_bunny_5xx`.
- [ ] **Step 2:** Run `uv run python manage.py test proxycache.tests.VideoStorageTest` → FAIL.
- [ ] **Step 3:** Implement `video_storage.py`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `Add Bunny video storage upload for Reels`.

### Task 3: Attach `video_url` in the Instagram feed

**Files:**

- Modify: `proxycache/services/insta_feed.py` (`instaFeed`, `instaById`), `README.md` (env table)
- Test: `proxycache/tests.py`

**Interfaces:**

- Consumes: Task 1 `MirroredReel`, Task 2 functions.
- Produces: `attach_reel_video_urls(posts: list, account: str) -> list` in `insta_feed.py`. For every dict post with `media_type == "VIDEO"` and an `id`: if a `MirroredReel` exists → `video_url = reel_public_url(record.path)`; else, while fewer than `MAX_REEL_UPLOADS_PER_REQUEST` uploads attempted and `media_url` present, `upload_reel(raw media_url, reel_path(...))` → on `True` create the record (ignore `IntegrityError` from a parallel request) and set `video_url`. Returns posts unchanged when `video_storage_configured()` is false. One DB query for existing records (`filter(account=…, post_id__in=…)`).
- Called in `instaFeed` on `posts` **before** `replace_media_urls_for_posts`; in `instaById` on `[raw_data]` before returning.

- [ ] **Step 1: Write failing tests** (patch `upload_reel` and `video_storage_configured` in `proxycache.services.insta_feed`):
  - `test_attach_skips_when_not_configured`: returns posts without `video_url`, `upload_reel` not called.
  - `test_attach_uses_existing_record`: record for `("volksverpetzer","10")` → `video_url == "https://vvp-video.b-cdn.net/reels/volksverpetzer/10.mp4"`, `upload_reel` not called.
  - `test_attach_uploads_new_reel_and_records_it`: upload returns `True` → record exists, `video_url` set, upload got the raw (unproxied) `media_url`.
  - `test_attach_failed_upload_leaves_no_url`: upload returns `False` → no record, no `video_url`.
  - `test_attach_caps_uploads_per_request`: 5 unmirrored reels → `upload_reel.call_count == 3`, 3 with `video_url`.
  - `test_attach_ignores_images`: `IMAGE`/`CAROUSEL_ALBUM` untouched.
  - `test_insta_feed_adds_video_url_before_proxying`: through `/proxy/instaFeed` (pattern of `test_insta`), a `VIDEO` post comes back with `video_url` on the Bunny host and `media_url` proxied.
- [ ] **Step 2:** Run `uv run python manage.py test proxycache` → new tests FAIL.
- [ ] **Step 3:** Implement and wire into both views; add the four env vars to the README env table.
- [ ] **Step 4:** Run `uv run python manage.py test` → all PASS; run the repo's linters as CI does.
- [ ] **Step 5:** Commit `Mirror Instagram Reels to Bunny and return video_url`.
- [ ] **Step 6:** Stop here for the user: open the server PR only on their go-ahead; before deploy they create the `vvp-video` storage + pull zone and set the env vars on prod and staging.

---

## App (`vvp_app`)

### Task 4: expo-video and `ReelVideo` component

**Files:**

- Modify: `package.json`, `pnpm-lock.yaml`, `jest-setup.ts` (global `expo-video` mock)
- Create: `src/components/posts/insta/ReelVideo.tsx`
- Test: `__tests__/components/posts/insta/ReelVideo.test.tsx`

**Interfaces:**

- Produces: `ReelVideo({ videoUrl: string; thumbnailUrl?: string; title: string; postId?: string; onPlay?: () => void; maxHeight?: number })` default export. Before tap: `UiPressable` (role button, label `` `Instagram Video abspielen: ${title}` ``, hint `"Startet die Wiedergabe des Videos"`) with `expo-image` cover (`contentFit="cover"`, corporate-colour background), `PlayIcon`, `UiBadge` "Video" (as in `YouTubePost`). Frame 9:16 of the feed width, height capped by `maxHeight` (default: `windowHeight * 0.7`). On tap: calls `onPlay`, mounts inner `ReelPlayer` which calls `useVideoPlayer(videoUrl, p => p.play())` and renders `VideoView` with native controls and fullscreen enabled (check the SDK 58 prop names in the expo-video docs). `ReelPlayer` pauses the player when its `postId` goes from visible to hidden in `src/helpers/feedVisibility.ts` (`publishVisiblePosts`/`clearVisiblePosts`/`isPostVisible`/`subscribeToVisiblePosts`; `Feed` publishes its viewable ids under a `useId()` key and clears them on unmount), and when `useIsFocused()` turns false. (Changed after the final review: the feed's `inView` only ever turns true.)

- [ ] **Step 1:** `npx expo install expo-video`; `chmod +x` prettier bin if lint-staged hits EACCES (see memory). Add a jest mock for `expo-video` in `jest-setup.ts` (`useVideoPlayer` returns `{ play: jest.fn(), pause: jest.fn() }` kept in a shared object for assertions, `VideoView` renders a `View` with `testID="reel-video-view"`).
- [ ] **Step 2: Write failing tests:**
  - `shows cover and no player before tap`: image with `thumbnailUrl` rendered, `useVideoPlayer` not called.
  - `renders without thumbnail`: `thumbnailUrl` undefined → play button still present, no crash.
  - `tap creates player, plays and calls onPlay`: after `fireEvent.press` → `useVideoPlayer` called with `videoUrl`, `play` called, `onPlay` called once, `reel-video-view` present.
  - `pauses when the feed scrolls it out of view`: after tap with `postId="r1"`, publish `["r1"]` then `["other"]` → `pause` called; `keeps playing where no list reports visibility`; `pauses when its screen loses focus`.
- [ ] **Step 3:** Run `pnpm test -- __tests__/components/posts/insta/ReelVideo.test.tsx` → FAIL.
- [ ] **Step 4:** Implement `ReelVideo.tsx`.
- [ ] **Step 5:** Run → PASS; `pnpm lint`, `pnpm check:ts`.
- [ ] **Step 6:** Run `pnpm prepare:fdroid` and confirm expo-video is still autolinked (it is FOSS) — then restore any files the script changed (`git status`).
- [ ] **Step 7:** Commit `Add expo-video and ReelVideo player for Instagram Reels`.

### Task 5: `InstaReelCard` and detail screen

**Files:**

- Modify: `src/types/posts.ts` (`InstaPostProperties.video_url?: HttpsUrl`)
- Create: `src/components/posts/insta/InstaReelCard.tsx`
- Modify: `src/components/posts/insta/InstaPostDetail.tsx`
- Test: `__tests__/components/posts/insta/InstaReelCard.test.tsx`, extend `__tests__/components/posts/insta/InstaPost.test.tsx`

**Interfaces:**

- Consumes: Task 4 `ReelVideo`.
- Produces: `InstaReelCard(properties: InstaPostProperties)` default export (`React.memo`). Renders `ReelVideo` (`videoUrl = video_url`, `thumbnailUrl = thumbnail_url`, `title` = caption excerpt, `postId = id`), `onPlay` → `registerPostInteraction(<permalink rewritten to wpUrl/insta/ like InstaPostCard>, "instagram", "play")` and `ContentStore.setStoredInstaPost(id, properties)`; below it the same caption excerpt + "mehr" button → `router.push(`/insta/${id}`)` as `InstaPostCard`. Extract the permalink rewrite and the excerpt+"mehr" block from `InstaPostCard` into shared helpers in the same folder rather than duplicating them.
- `InstaPostDetail`: when `video_url` is set, render `ReelVideo` instead of `InstaPostImage` (no `postId`: pauses only on blur/unmount).

- [ ] **Step 1: Write failing tests:**
  - `InstaReelCard` renders caption excerpt and "mehr"; pressing "mehr" pushes `/insta/<id>`.
  - Triggering `ReelVideo`'s `onPlay` (mock `ReelVideo`, call its prop) → `registerPostInteraction` with `("https://volksverpetzer.de/insta/…", "instagram", "play")` and `setStoredInstaPost` called.
  - `InstaPostDetail` with `video_url` renders `ReelVideo` and not `InstaPostImage`; without it, unchanged.
- [ ] **Step 2:** Run the two test files → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS (including existing `InstaPost.test.tsx`); `pnpm lint`, `pnpm check:ts`.
- [ ] **Step 5:** Commit `Show Instagram Reels in a card and on the detail screen`.

### Task 6: Feed, favorites and loader keep Reels

**Files:**

- Create: `src/components/posts/insta/instaCard.ts`
- Modify: `src/screens/Home/fetchers/InstagramFetcher.ts`, `src/screens/PersonalTab/components/MyFavs.tsx:100-104,110`, `src/components/loader/LoadInstaPost.tsx:35`
- Test: `__tests__/helpers/fetchers/InstagramFetcher.test.ts`, `__tests__/components/PersonalTabFeeds/MyFavs.test.tsx`, new `__tests__/components/posts/insta/instaCard.test.ts`

**Interfaces:**

- Consumes: Task 5 `InstaReelCard`, `video_url`.
- Produces (in `instaCard.ts`, next to the cards to avoid a helpers→components import):
  - `isDisplayableInstaPost(post: InstaPostProperties | undefined): boolean` — `IMAGE`, `CAROUSEL_ALBUM`, or `VIDEO` with a non-empty `video_url`.
  - `instaCardFor(post: InstaPostProperties): typeof InstaPostCard | typeof InstaReelCard` — `InstaReelCard` for `VIDEO`, else `InstaPostCard`.
- `InstagramFetcher.displayablePosts` filters with `isDisplayableInstaPost` and maps with `instaCardFor(post)`; `MyFavs` replaces its `media_type` check with `isDisplayableInstaPost` and uses `instaCardFor`; `LoadInstaPost.renderPost` renders `instaCardFor(post)`. Update the comment above `displayablePosts`.

- [ ] **Step 1: Write/update failing tests** (mock `InstaReelCard` like `InstaPostCard`):
  - `instaCard.test.ts`: `VIDEO` without `video_url` → not displayable; with `video_url` → displayable and `instaCardFor` returns `InstaReelCard`; `IMAGE` → `InstaPostCard`; `undefined` → not displayable.
  - `InstagramFetcher.test.ts`: existing `item({ id: "3", media_type: "VIDEO" })` still dropped; new `keeps videos with a video_url as reel cards` with `video_url: "https://vvp-video.b-cdn.net/reels/acc/4.mp4"` → included with `InstaReelCard`.
  - `MyFavs.test.tsx`: a favorited Reel with `video_url` is listed with `InstaReelCard`.
- [ ] **Step 2:** Run the three test files → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS; full `pnpm lint`, `pnpm check`, `pnpm test`.
- [ ] **Step 5:** Commit `Keep Instagram Reels with a Bunny video in feed and favorites`.
- [ ] **Step 6:** Device check against a server with mirroring (staging) on iOS and Android: cover shows, tap plays with sound, fullscreen works, scrolling away pauses, detail screen and favorites play, network log shows no request to `fbcdn`/`cdninstagram` for the video. Then stop for the user: PR only on their go-ahead.

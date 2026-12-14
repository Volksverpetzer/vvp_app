import { describe, expect, it, jest } from "@jest/globals";

import InstaPostCard from "#/components/posts/insta/InstaPostCard";
import InstaReelCard from "#/components/posts/insta/InstaReelCard";
import {
  instaCardFor,
  isDisplayableInstaPost,
} from "#/components/posts/insta/instaCard";
import type { InstaPostProperties } from "#/types";

jest.mock("#/components/posts/insta/InstaPostCard", () => ({
  __esModule: true,
  default: "InstaPostCard",
}));
jest.mock("#/components/posts/insta/InstaReelCard", () => ({
  __esModule: true,
  default: "InstaReelCard",
}));

const post = (overrides: Partial<InstaPostProperties>) =>
  ({ id: "1", media_type: "IMAGE", ...overrides }) as InstaPostProperties;
const VIDEO_URL = "https://vvp-video.b-cdn.net/reels/acc/1.mp4";

describe("isDisplayableInstaPost", () => {
  it("shows images and carousels", () => {
    expect(isDisplayableInstaPost(post({}))).toBe(true);
    expect(isDisplayableInstaPost(post({ media_type: "CAROUSEL_ALBUM" }))).toBe(
      true,
    );
  });

  it("shows videos only with a video_url", () => {
    expect(isDisplayableInstaPost(post({ media_type: "VIDEO" }))).toBe(false);
    expect(
      isDisplayableInstaPost(
        post({ media_type: "VIDEO", video_url: VIDEO_URL }),
      ),
    ).toBe(true);
  });

  it("hides missing posts", () => {
    expect(isDisplayableInstaPost(undefined)).toBe(false);
  });
});

describe("instaCardFor", () => {
  it("picks the Reel card for videos and the photo card otherwise", () => {
    expect(
      instaCardFor(post({ media_type: "VIDEO", video_url: VIDEO_URL })),
    ).toBe(InstaReelCard);
    expect(instaCardFor(post({}))).toBe(InstaPostCard);
  });
});

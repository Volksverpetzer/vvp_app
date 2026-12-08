import InstaPostCard from "#/components/posts/insta/InstaPostCard";
import InstaReelCard from "#/components/posts/insta/InstaReelCard";
import type { InstaPostProperties } from "#/types";

/**
 * Whether the app can show this Instagram post: photos and carousels, and
 * Reels whose video the server copied to our Bunny video zone (video_url).
 * Other videos aren't shown.
 */
export const isDisplayableInstaPost = (
  post: InstaPostProperties | undefined,
): boolean =>
  post?.media_type === "IMAGE" ||
  post?.media_type === "CAROUSEL_ALBUM" ||
  (post?.media_type === "VIDEO" && !!post.video_url);

/** The feed card for an Instagram post: the Reel card for videos. */
export const instaCardFor = (post: InstaPostProperties) =>
  post.media_type === "VIDEO" ? InstaReelCard : InstaPostCard;

import { useRouter } from "expo-router";
import React, { useCallback, useMemo } from "react";
import { View } from "react-native";

import ReelVideo from "#/components/posts/insta/ReelVideo";
import {
  InstaCaptionTeaser,
  captionExcerpt,
  toAppInstaUrl,
} from "#/components/posts/insta/instaShared";
import Config from "#/constants/Config";
import { CARD_CONTENT_GAP } from "#/constants/GlobalStyles";
import ContentStore from "#/helpers/Stores/ContentStore";
import { registerPostInteraction } from "#/helpers/network/Analytics";
import type { InstaPostProperties } from "#/types";

/**
 * An Instagram Reel in the feed: cover with play button, played natively
 * from our Bunny video zone, with the caption excerpt below.
 */
const InstaReelCard = (properties: InstaPostProperties) => {
  const { id, permalink, caption, thumbnail_url, video_url } = properties;
  const router = useRouter();

  const appUrl = useMemo(
    () => toAppInstaUrl(permalink, Config.wpUrl),
    [permalink],
  );

  const handlePress = useCallback(async () => {
    // Store this post first: the detail screen reads the stored copy, and an
    // older one may lack the video_url. The open is counted there.
    await ContentStore.setStoredInstaPost(id, properties);
    router.push(`/insta/${id}`);
  }, [id, properties, router]);

  const handlePlay = useCallback(() => {
    registerPostInteraction(appUrl, "instagram", "play");
    // Lets the detail screen and favorites show the post without a refetch.
    ContentStore.setStoredInstaPost(id, properties);
  }, [appUrl, id, properties]);

  if (!video_url) return null;

  return (
    <View style={{ gap: CARD_CONTENT_GAP }}>
      <ReelVideo
        videoUrl={video_url}
        thumbnailUrl={thumbnail_url}
        title={captionExcerpt(caption)}
        postId={id}
        onPlay={handlePlay}
      />
      <InstaCaptionTeaser caption={caption} onPress={handlePress} />
    </View>
  );
};

export default React.memo(InstaReelCard);

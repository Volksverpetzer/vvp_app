import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { decode } from "html-entities";
import React, { useCallback, useEffect, useState } from "react";

import ArticleCard from "#/components/posts/ArticleCard";
import { onLinkPress } from "#/helpers/Linking";
import { onShare } from "#/helpers/Sharing";
import { formatResultDate } from "#/hooks/useAISearch";
import type { AISearchResponse } from "#/types";

// The passage is cut out of the middle of an article, so it can run long.
const EXCERPT_LINES = 6;

/**
 * The passage the AI search found, as plain text between ellipses, so it
 * reads as a cut-out rather than as the article's own blurb.
 */
export const formatAIExcerpt = (text: string): string => {
  const plain = decode(text.replaceAll(/<[^>]*>/g, " "))
    .replaceAll(/\s+/g, " ")
    .trim()
    // Don't double up ellipses the passage already has at either end.
    .replace(/^(?:…|\.{3})\s*/, "")
    .replace(/\s*(?:…|\.{3})$/, "");
  return plain ? `… ${plain} …` : "";
};

interface AISearchResultPostProperties {
  item: AISearchResponse;
  /** Passed by GenericPost; the hit has nothing to load lazily. */
  inView?: boolean;
}

/**
 * An AI search hit in the look of a home feed article: image, title,
 * "host · date" and, instead of the blurb, the passage the search found.
 */
const AISearchResultPost = ({ item }: AISearchResultPostProperties) => {
  const router = useRouter();
  const [imageFailed, setImageFailed] = useState(false);

  // A recycled list item may get a new image after the old one failed.
  useEffect(() => {
    setImageFailed(false);
  }, [item.image]);

  const hostname = Linking.parse(item.url).hostname ?? item.url;
  const meta = item.date
    ? `${hostname} · ${formatResultDate(item.date)}`
    : hostname;

  const handlePress = useCallback(() => {
    onLinkPress(item.url, router);
  }, [item.url, router]);

  const handleLongPress = useCallback(() => {
    onShare(item.url, { location: "longPressPost" });
  }, [item.url]);

  return (
    <ArticleCard
      title={decode(item.title ?? "")}
      meta={meta}
      excerpt={formatAIExcerpt(item.text)}
      excerptLines={EXCERPT_LINES}
      imageUrl={item.image && !imageFailed ? item.image : null}
      onImageError={() => setImageFailed(true)}
      onPress={handlePress}
      onLongPress={handleLongPress}
    />
  );
};

export default React.memo(AISearchResultPost);

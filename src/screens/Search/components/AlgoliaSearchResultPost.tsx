import { useRouter } from "expo-router";
import { decode } from "html-entities";
import React, { useCallback, useEffect, useState } from "react";

import ArticleCard from "#/components/posts/ArticleCard";
import Config from "#/constants/Config";
import { onLinkPress } from "#/helpers/Linking";
import { onShare } from "#/helpers/Sharing";
import { upgradeToHttps } from "#/helpers/utils/httpsUrl";

/** The fields of a WP Search with Algolia record that the card uses. */
export interface AlgoliaHit {
  objectID: string;
  post_title?: string;
  /** Unix seconds. */
  post_date?: number;
  post_excerpt?: string;
  permalink?: string;
  post_author?: { display_name?: string };
  taxonomies?: { author?: string[]; category?: string[] };
  images?: { social?: { url?: string } };
  yoast_seo_metadesc?: string;
}

const stripHtml = (html: string) =>
  decode(html.replaceAll(/<[^>]*>/g, " "))
    .replaceAll(/\s+/g, " ")
    .trim();

const formatDate = (seconds: number) => {
  const date = new Date(seconds * 1000);
  return `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
};

/** "Autor, Autorin | 6.7.2026", as in the feed (minus the reading time). */
export const algoliaMeta = (hit: AlgoliaHit): string => {
  const authors =
    hit.taxonomies?.author?.join(", ") || hit.post_author?.display_name || "";
  const date = hit.post_date ? formatDate(hit.post_date) : "";
  return [authors, date].filter(Boolean).join(" | ");
};

/** The article's blurb: its excerpt, or else its meta description. */
export const algoliaExcerpt = (hit: AlgoliaHit): string =>
  stripHtml(hit.post_excerpt ?? "") || stripHtml(hit.yoast_seo_metadesc ?? "");

/** The first category that the feed also shows as a badge. */
export const algoliaCategory = (hit: AlgoliaHit): string | undefined => {
  const important = new Set(Object.values(Config.importantCats ?? {}));
  return hit.taxonomies?.category?.find((name) => important.has(name));
};

interface AlgoliaSearchResultPostProperties {
  hit: AlgoliaHit;
  /** Passed by GenericPost; the hit has nothing to load lazily. */
  inView?: boolean;
}

/**
 * An Algolia search hit in the look of a home feed article. The record
 * carries the share image, authors, category and blurb, so no extra request
 * is needed.
 */
const AlgoliaSearchResultPost = ({
  hit,
}: AlgoliaSearchResultPostProperties) => {
  const router = useRouter();
  const [imageFailed, setImageFailed] = useState(false);
  const image = hit.images?.social?.url;

  // A recycled list item may get a new image after the old one failed.
  useEffect(() => {
    setImageFailed(false);
  }, [image]);

  // Older records may still carry an http:// permalink.
  const link = upgradeToHttps(hit.permalink);

  const handlePress = useCallback(() => {
    if (link) onLinkPress(link, router);
  }, [link, router]);

  const handleLongPress = useCallback(() => {
    if (link) onShare(link, { location: "longPressPost" });
  }, [link]);

  const category = algoliaCategory(hit);

  return (
    <ArticleCard
      title={decode(hit.post_title ?? "")}
      meta={algoliaMeta(hit)}
      excerpt={algoliaExcerpt(hit)}
      imageUrl={image && !imageFailed ? image : null}
      onImageError={() => setImageFailed(true)}
      badge={category ? { label: category, color: "primary" } : undefined}
      onPress={handlePress}
      onLongPress={handleLongPress}
    />
  );
};

export default React.memo(AlgoliaSearchResultPost);

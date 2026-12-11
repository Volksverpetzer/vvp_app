import { useIsFocused } from "expo-router/react-navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { StarIcon } from "#/components/Icons";
import GenericPost from "#/components/posts/GenericPost";
import {
  instaCardFor,
  isDisplayableInstaPost,
} from "#/components/posts/insta/instaCard";
import UiEmptyState from "#/components/ui/UiEmptyState";
import UiSpace from "#/components/ui/UiSpace";
import UiSpinner from "#/components/ui/UiSpinner";
import Config from "#/constants/Config";
import { spacing } from "#/constants/Spacing";
import Post from "#/helpers/Post";
import FavoritesStore from "#/helpers/Stores/FavoritesStore";
import API from "#/helpers/network/ServerAPI";
import WordPressAPI from "#/helpers/network/WordPressAPI";
import { updateBadgeState } from "#/helpers/provider/BadgeProvider";
import { findSecondaryWpFeed } from "#/helpers/utils/feeds";
import {
  fetchInstaPostFromAnyAccount,
  hasStaleMediaUrls,
} from "#/helpers/utils/instaPost";
import type { ScrollViewVisibility } from "#/hooks/useScrollViewVisibility";
import { useTabBarClearance } from "#/hooks/useTabBarClearance";
import { mapPodcastEpisode } from "#/screens/Home/fetchers/PodcastFetcher";
import { WordPressFetcher } from "#/screens/Home/fetchers/WordPressFetcher";
import type {
  ArticleProperties,
  HttpsUrl,
  InstaPostProperties,
  PodcastEpisodeProperties,
} from "#/types";
import { FAV_TYPE_ARTICLE, FAV_TYPE_INSTA, FAV_TYPE_PODCAST } from "#/types";

type FavoritePost =
  | Post<{ article: ArticleProperties }>
  | Post<InstaPostProperties>
  | Post<PodcastEpisodeProperties>;

// Reuse one API client per secondary site instead of rebuilding it for every
// favorite on every load.
const secondaryApiCache = new Map<
  HttpsUrl,
  ReturnType<typeof WordPressAPI.create>
>();
const secondaryApiFor = (handle: HttpsUrl) => {
  let api = secondaryApiCache.get(handle);
  if (!api) {
    api = WordPressAPI.create(handle);
    secondaryApiCache.set(handle, api);
  }
  return api;
};

const loadFavoriteArticlePost = async (
  slug: string,
  originalUrl?: HttpsUrl,
): Promise<Post<{ article: ArticleProperties }> | undefined> => {
  // Articles from a secondary WordPress feed (e.g. Prüfpunkt) live on their own
  // site, so reload them from that site's API instead of the primary one — which
  // would 404 and purge the favorite below.
  const secondaryWp = findSecondaryWpFeed(
    originalUrl,
    Config.wpUrl,
    Config.feeds?.wp,
  );
  const api = secondaryWp ? secondaryApiFor(secondaryWp.handle) : null;
  const article = api
    ? await api.getPost(slug)
    : await WordPressAPI.getPost(slug);
  if (!article) {
    console.warn(
      `Article not found for slug: ${slug}, removing from favorites`,
    );
    await FavoritesStore.removeFavorite(slug);
    return undefined;
  }

  return WordPressFetcher.mapArticleToPost(article, 1);
};

const loadFavoriteInstaPost = async (
  id: string,
  payload?: InstaPostProperties,
): Promise<Post<InstaPostProperties> | undefined> => {
  try {
    // Prefer the snapshot stored with the favorite (works without the
    // backend). Re-fetch when there is none, or when its image links can't be
    // refreshed once Instagram's expire (saved before vvp_app_server#41):
    // those would never load again.
    let post = payload;
    if (!post || hasStaleMediaUrls(post)) {
      try {
        post = await fetchInstaPostFromAnyAccount(id);
      } catch (error) {
        // Keep the snapshot: its caption and link still work.
        if (!payload) throw error;
        console.warn(`Could not refresh Instagram favorite ${id}:`, error);
      }
    }
    if (!isDisplayableInstaPost(post)) {
      return undefined;
    }

    return new Post<InstaPostProperties>(
      post.timestamp,
      post.id,
      instaCardFor(post),
      post,
      [{ url: post.permalink, title: "Instagram Post teilen" }],
      1,
      post.id,
      FAV_TYPE_INSTA,
    );
  } catch (error) {
    console.error(`Failed to load Instagram favorite ${id}:`, error);
    return undefined;
  }
};

const loadFavoritePodcast = async (
  id: string,
  payload?: PodcastEpisodeProperties,
): Promise<Post<PodcastEpisodeProperties> | undefined> => {
  try {
    // Prefer the snapshot stored with the favorite; Podigee has no by-id
    // endpoint, so otherwise search the (server-cached) feed for the episode.
    if (payload) return mapPodcastEpisode(payload) ?? undefined;

    // getPodcastFeed throws on a malformed response, which lands in the catch
    // below and keeps the favorite. Only purge when the feed loaded with
    // episodes and this one is genuinely gone — an empty list is more likely
    // an upstream hiccup than every episode being deleted.
    const episodes = await API.getPodcastFeed();
    const episode = episodes.find((e) => e.id === id);
    if (!episode) {
      if (episodes.length > 0) {
        console.warn(
          `Podcast episode not found for id: ${id}, removing from favorites`,
        );
        await FavoritesStore.removeFavorite(id);
      }
      return undefined;
    }
    return mapPodcastEpisode(episode) ?? undefined;
  } catch (error) {
    console.error(`Failed to load podcast favorite ${id}:`, error);
    return undefined;
  }
};

/** Reports where a favorite sits, so a Reel in it pauses when scrolled away. */
const VisibilityItem = ({
  id,
  visibility,
  children,
}: {
  id: string;
  visibility?: ScrollViewVisibility;
  children: ReactNode;
}) => {
  useEffect(() => () => visibility?.onItemLayout(id, null), [id, visibility]);
  return (
    <View
      testID={`fav-${id}`}
      onLayout={(event) => {
        const { y, height } = event.nativeEvent.layout;
        visibility?.onItemLayout(id, { y, height });
      }}
    >
      {children}
    </View>
  );
};

type MyFavsProps = {
  /** From the ScrollView around the list. */
  visibility?: ScrollViewVisibility;
};

const MyFavs = ({ visibility }: MyFavsProps) => {
  const [posts, setPosts] = useState<FavoritePost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const focused = useIsFocused();
  const requestIdRef = useRef(0);
  const tabBarClearance = useTabBarClearance();

  useEffect(() => {
    let isMounted = true;
    const currentRequestId = ++requestIdRef.current;

    const loadFavorites = async () => {
      setIsLoading(true);
      const favs = await FavoritesStore.getAllFavorites();
      const results = await Promise.allSettled(
        Object.entries(favs)
          .reverse()
          .map(async ([fav, { contentType, originalUrl, payload }]) => {
            try {
              switch (contentType) {
                case FAV_TYPE_ARTICLE:
                  return await loadFavoriteArticlePost(fav, originalUrl);
                case FAV_TYPE_INSTA:
                  return await loadFavoriteInstaPost(
                    fav,
                    payload as InstaPostProperties | undefined,
                  );
                case FAV_TYPE_PODCAST:
                  return await loadFavoritePodcast(
                    fav,
                    payload as PodcastEpisodeProperties | undefined,
                  );
              }
            } catch (error) {
              console.error(
                `Failed to load favorite "${fav}" (${contentType}):`,
                error,
              );
            }
          }),
      );

      if (!isMounted || currentRequestId !== requestIdRef.current) {
        return;
      }

      setPosts(
        results
          .filter(
            (result): result is PromiseFulfilledResult<FavoritePost> =>
              result.status === "fulfilled" && result.value !== undefined,
          )
          .map((result) => result.value),
      );
      setIsLoading(false);
    };

    if (focused) {
      updateBadgeState({ personal: false });
      loadFavorites().catch((error) => {
        console.error("Failed to load favorites:", error);
        if (isMounted && currentRequestId === requestIdRef.current) {
          setIsLoading(false);
        }
      });
    }

    return () => {
      isMounted = false;
    };
  }, [focused]);

  return (
    <View
      testID="favs-list"
      onLayout={(event) =>
        visibility?.onContainerLayout(event.nativeEvent.layout.y)
      }
      style={{
        flex: 1,
        gap: spacing.xl,
        paddingBottom: tabBarClearance,
      }}
    >
      {isLoading ? (
        <UiSpinner text="Lade Favoriten..." />
      ) : (
        posts.map((post) => (
          <VisibilityItem key={post.id} id={post.id} visibility={visibility}>
            <GenericPost
              component={post.component}
              data={post.data}
              contentFavIdentifier={post.contentFavIdentifier}
              contentType={post.contentType}
              shareable={post.shareable}
              inView={true}
            />
          </VisibilityItem>
        ))
      )}
      <UiSpace size={spacing.huge} />
      <UiEmptyState icon={<StarIcon />}>
        Klicke auf den Stern bei Artikeln und Posts, um sie zu den Favoriten
        hinzuzufügen
      </UiEmptyState>
    </View>
  );
};

export default MyFavs;

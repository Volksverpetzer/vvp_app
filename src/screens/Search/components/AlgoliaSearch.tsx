import { searchClient } from "@algolia/client-search";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import type {
  Animated,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from "react-native";

import { SearchIcon } from "#/components/Icons";
import BackToTopButton from "#/components/buttons/BackToTopButton";
import GenericPost from "#/components/posts/GenericPost";
import UiButton from "#/components/ui/UiButton";
import UiEmptyState from "#/components/ui/UiEmptyState";
import UiErrorCard from "#/components/ui/UiErrorCard";
import UiSpinner from "#/components/ui/UiSpinner";
import Config from "#/constants/Config";
import { globalStyles } from "#/constants/GlobalStyles";
import { spacing } from "#/constants/Spacing";
import { upgradeToHttps } from "#/helpers/utils/httpsUrl";
import { useBackToTop } from "#/hooks/useBackToTop";
import FetcherUtilities from "#/screens/Home/fetchers/FetcherUtilities";
import AlgoliaSearchResultPost from "#/screens/Search/components/AlgoliaSearchResultPost";
import type { AlgoliaHit } from "#/screens/Search/components/AlgoliaSearchResultPost";
import SearchOrderToggle from "#/screens/Search/components/SearchOrderToggle";
import { FAV_TYPE_ARTICLE } from "#/types";
import type { SearchOrder } from "#/types";

// The WordPress slug is the permalink's last path segment.
const slugFromPermalink = (permalink?: string) =>
  permalink?.split("/").findLast(Boolean);

// Created lazily: variants without an Algolia config use WpSearch instead.
let algoliaClient: ReturnType<typeof searchClient> | undefined;
const getAlgoliaClient = () => {
  algoliaClient ??= searchClient(
    Config.algolia.appId,
    Config.algolia.searchKey,
  );
  return algoliaClient;
};

interface AlgoliaSearchProperties {
  searchString: string;
  /** Changes on every submit, so resending the same query searches again. */
  searchNonce?: number;
  maxResults?: number;
  onResultsLength?: (
    count: number,
  ) => void; /** Receives the list's scroll offset so the search header can collapse. */
  scrollOffsetY?: Animated.Value;
}

const AlgoliaSearchResults = ({
  searchString,
  searchNonce,
  maxResults = 10,
  onResultsLength,
  scrollOffsetY,
}: AlgoliaSearchProperties) => {
  const [results, setResults] = useState<AlgoliaHit[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [order, setOrder] = useState<SearchOrder>("relevance");
  const listReference = useRef<FlatList>(null);
  const backToTop = useBackToTop();

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      backToTop.onScroll(event);
      scrollOffsetY?.setValue(event.nativeEvent.contentOffset.y);
    },
    [backToTop, scrollOffsetY],
  );

  // A new search starts in relevance order again.
  useEffect(() => {
    setOrder("relevance");
  }, [searchString, searchNonce]);

  useEffect(() => {
    if (!searchString || searchString.length < 2) {
      setResults([]);
      setHasError(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setHasError(false);
    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const { hits } = await getAlgoliaClient().searchSingleIndex({
          indexName:
            (order === "newest" && Config.algolia.newestIndexName) ||
            Config.algolia.indexName,
          searchParams: {
            query: searchString,
            hitsPerPage: maxResults,
            // The website and faktencheck search share this index and key;
            // the tag splits app searches out in Algolia Analytics.
            analyticsTags: ["app"],
          },
        });
        if (!cancelled) {
          setResults(hits as AlgoliaHit[]);
          onResultsLength?.(hits.length);
          setIsLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Algolia search error:", error);
          setResults([]);
          setHasError(true);
          setIsLoading(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // searchNonce and retryCount re-run an unchanged query after a failure
  }, [
    searchString,
    maxResults,
    onResultsLength,
    searchNonce,
    retryCount,
    order,
  ]);

  // Same card as an article in the home feed, share and favorite included.
  const renderItem = useCallback(
    ({ item }: { item: AlgoliaHit }) => (
      <GenericPost
        component={AlgoliaSearchResultPost}
        data={{ hit: item }}
        shareable={FetcherUtilities.shareLink(
          upgradeToHttps(item.permalink),
          "Artikel teilen",
        )}
        contentFavIdentifier={slugFromPermalink(item.permalink)}
        contentType={FAV_TYPE_ARTICLE}
        inView
      />
    ),
    [],
  );

  // "Neueste" needs a replica of the index sorted by date. Shown while loading
  // too, so the switch stays in place when the other order loads.
  const orderToggle = Config.algolia.newestIndexName ? (
    <SearchOrderToggle value={order} onChange={setOrder} />
  ) : null;

  if (isLoading) {
    return (
      <View style={globalStyles.container}>
        {orderToggle}
        <UiSpinner text="Artikel werden gesucht …" />
      </View>
    );
  }

  if (hasError) {
    return (
      <View style={[itemStyles.emptyContainer, { gap: spacing.lg }]}>
        <UiErrorCard text="Suche fehlgeschlagen. Bitte versuche es erneut." />
        <UiButton
          label="Erneut versuchen"
          onPress={() => setRetryCount((count) => count + 1)}
        />
      </View>
    );
  }

  if (results.length === 0 && searchString.length >= 2) {
    return (
      <View style={itemStyles.emptyContainer}>
        <UiEmptyState icon={<SearchIcon />}>
          Keine Ergebnisse gefunden
        </UiEmptyState>
      </View>
    );
  }

  return (
    <View style={globalStyles.container}>
      <FlatList
        ref={listReference}
        data={results}
        contentContainerStyle={{
          paddingBottom: 100,
          gap: spacing.xl,
        }}
        keyExtractor={(item) => item.objectID}
        renderItem={renderItem}
        ListHeaderComponent={orderToggle}
        initialNumToRender={5}
        maxToRenderPerBatch={10}
        windowSize={5}
        keyboardDismissMode="on-drag"
        onScroll={handleScroll}
        scrollEventThrottle={16}
      />
      <BackToTopButton
        visible={backToTop.visible}
        onPress={() =>
          listReference.current?.scrollToOffset({ offset: 0, animated: true })
        }
      />
    </View>
  );
};

const itemStyles = StyleSheet.create({
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
});

export default AlgoliaSearchResults;

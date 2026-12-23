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
import { globalStyles } from "#/constants/GlobalStyles";
import { spacing } from "#/constants/Spacing";
import WordPressAPI from "#/helpers/network/WordPressAPI";
import { useBackToTop } from "#/hooks/useBackToTop";
import { WordPressFetcher } from "#/screens/Home/fetchers/WordPressFetcher";
import SearchOrderToggle from "#/screens/Search/components/SearchOrderToggle";
import type { LoadArticlePostProperties, SearchOrder } from "#/types";

interface WpSearchProperties {
  searchString: string;
  /** Changes on every submit, so resending the same query searches again. */
  searchNonce?: number;
  onResultsLength?: (
    count: number,
  ) => void; /** Receives the list's scroll offset so the search header can collapse. */
  scrollOffsetY?: Animated.Value;
}

/**
 * Article search against the WordPress REST API of the app's own site
 * (Config.wpUrl). Used by variants without an Algolia index.
 */
const WpSearchResults = ({
  searchString,
  searchNonce,
  onResultsLength,
  scrollOffsetY,
}: WpSearchProperties) => {
  const [results, setResults] = useState<LoadArticlePostProperties[]>([]);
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
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const posts = await WordPressAPI.searchPosts(
          searchString,
          1,
          controller.signal,
          order,
        );
        if (controller.signal.aborted) return;
        setResults(posts);
        onResultsLength?.(posts.length);
        setIsLoading(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("WordPress search error:", error);
        setResults([]);
        setHasError(true);
        setIsLoading(false);
      }
    }, 300);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
    // searchNonce and retryCount re-run an unchanged query after a failure
  }, [searchString, onResultsLength, searchNonce, retryCount, order]);

  // The feed's own article card: image, reading progress, view counter,
  // share and favorite.
  const renderItem = useCallback(
    ({ item, index }: { item: LoadArticlePostProperties; index: number }) => {
      const post = WordPressFetcher.mapArticleToPost(item, index);
      return (
        <GenericPost
          component={post.component}
          data={post.data}
          shareable={post.shareable}
          contentFavIdentifier={post.contentFavIdentifier}
          contentType={post.contentType}
          inView
        />
      );
    },
    [],
  );

  // WordPress sorts by date on the server. Shown while loading too, so the
  // switch stays in place when the other order loads.
  const orderToggle = <SearchOrderToggle value={order} onChange={setOrder} />;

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
      <View style={[styles.emptyContainer, { gap: spacing.lg }]}>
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
      <View style={styles.emptyContainer}>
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
        contentContainerStyle={{ paddingBottom: 100, gap: spacing.xl }}
        keyExtractor={(item) => String(item.id)}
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

const styles = StyleSheet.create({
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
});

export default WpSearchResults;

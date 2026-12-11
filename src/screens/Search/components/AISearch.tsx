import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import type {
  Animated,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from "react-native";

import { SafetyIcon } from "#/components/Icons";
import FaktenBot from "#/components/animations/FaktenBot";
import BackToTopButton from "#/components/buttons/BackToTopButton";
import GenericPost from "#/components/posts/GenericPost";
import UiEmptyState from "#/components/ui/UiEmptyState";
import UiPillToggle from "#/components/ui/UiPillToggle";
import type { PillToggleOption } from "#/components/ui/UiPillToggle";
import UiPressable from "#/components/ui/UiPressable";
import UiSpinner from "#/components/ui/UiSpinner";
import UiText from "#/components/ui/UiText";
import { radii } from "#/constants/BorderRadius";
import Colors from "#/constants/Colors";
import { globalStyles } from "#/constants/GlobalStyles";
import { layers } from "#/constants/Layers";
import { spacing } from "#/constants/Spacing";
import { sortAISearchResults, useAISearch } from "#/hooks/useAISearch";
import type { AISearchOrder } from "#/hooks/useAISearch";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import { useBackToTop } from "#/hooks/useBackToTop";
import FetcherUtilities from "#/screens/Home/fetchers/FetcherUtilities";
import AISearchResultPost from "#/screens/Search/components/AISearchResultPost";
import type { AISearchResponse } from "#/types";

interface AISearchProperties {
  search: string;
  /**
   * Bumped on every submit. Resets the order even when the same text is sent
   * again; the request itself is not repeated, as the AI search has a daily
   * limit (an error offers its own reload).
   */
  searchNonce?: number;
  setResultsLength: (results: number) => void;
  setIsLoading: (loading: boolean) => void;
  showFaktenBot?: boolean; /** Receives the list's scroll offset so the search header can collapse. */
  scrollOffsetY?: Animated.Value;
}

const ORDER_OPTIONS: readonly PillToggleOption<AISearchOrder>[] = [
  { key: "relevance", label: "Relevanz" },
  { key: "newest", label: "Neueste" },
];

const AISearch = ({
  search,
  searchNonce,
  setResultsLength,
  setIsLoading,
  showFaktenBot = false,
  scrollOffsetY,
}: AISearchProperties) => {
  const { results, error, noResults, loadingMessage, reactionValue, reload } =
    useAISearch({ search, setResultsLength, setIsLoading });
  const router = useRouter();
  const colorScheme = useAppColorScheme();
  const { primary: corporate, surfaceInput, textMuted } = Colors[colorScheme];
  const listReference = useRef<FlatList>(null);
  const backToTop = useBackToTop();
  const [order, setOrder] = useState<AISearchOrder>("relevance");
  const sortedResults = useMemo(
    () => sortAISearchResults(results, order),
    [results, order],
  );
  // Sorting by date only makes sense when the backend sends dates.
  const canSortByDate = results.some((item) => item.date);

  // A new search starts in the backend's order again.
  useEffect(() => {
    setOrder("relevance");
  }, [search, searchNonce]);

  const changeOrder = useCallback((next: AISearchOrder) => {
    setOrder(next);
    listReference.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      backToTop.onScroll(event);
      scrollOffsetY?.setValue(event.nativeEvent.contentOffset.y);
    },
    [backToTop, scrollOffsetY],
  );

  // Same card as an article in the home feed, share bar included.
  const renderItem = useCallback(
    ({ item }: { item: AISearchResponse }) => (
      <GenericPost
        component={AISearchResultPost}
        data={{ item }}
        shareable={FetcherUtilities.shareLink(item.url, "Artikel teilen")}
        inView
      />
    ),
    [],
  );

  if (results.length === 0 && !error && !noResults) {
    return (
      <View style={globalStyles.centered}>
        <UiSpinner
          text={loadingMessage || "KI-Suche aktiviert - kann kurz dauern"}
        />
        {showFaktenBot && (
          <View
            style={{
              position: "absolute",
              top: 20,
              right: 20,
              width: 150,
              height: 150,
            }}
          >
            <FaktenBot search={true} reaction={reactionValue} />
          </View>
        )}
      </View>
    );
  }

  if (noResults) {
    return (
      <View style={globalStyles.centered}>
        <UiEmptyState icon={<SafetyIcon />}>
          Keine passenden Ergebnisse gefunden
        </UiEmptyState>
      </View>
    );
  }

  if (error) {
    return (
      <View style={globalStyles.centered}>
        <UiText>{error}</UiText>
        <UiText>Melde uns den Fake hier:</UiText>
        <UiPressable
          accessibilityRole="button"
          onPress={() => {
            router.navigate({
              pathname: "/contact",
              params: { category: "app_feedback", url: search },
            });
          }}
          style={[
            globalStyles.row,
            styles.reportButton,
            { backgroundColor: corporate },
          ]}
        >
          <UiText style={globalStyles.whiteText}>Jetzt melden</UiText>
        </UiPressable>
        <UiPressable
          accessibilityRole="button"
          onPress={() => {
            reload();
          }}
          style={[
            globalStyles.row,
            styles.reportButton,
            { backgroundColor: corporate, marginTop: spacing.md },
          ]}
        >
          <UiText style={globalStyles.whiteText}>Neu Laden</UiText>
        </UiPressable>
        {showFaktenBot && (
          <View
            style={{
              position: "absolute",
              top: 20,
              right: 20,
              width: 150,
              height: 150,
            }}
          >
            <FaktenBot search={false} reaction={reactionValue} />
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, height: "100%", paddingTop: spacing.xl }}>
      {showFaktenBot && (
        <View
          style={{
            position: "absolute",
            top: 20,
            right: 20,
            width: 150,
            height: 150,
            zIndex: layers.raised,
          }}
        >
          <FaktenBot search={false} reaction={reactionValue} />
        </View>
      )}
      <FlatList
        ref={listReference}
        data={sortedResults}
        keyExtractor={(item, index) => `${item.url}-${index}`}
        ListHeaderComponent={
          canSortByDate ? (
            <UiPillToggle<AISearchOrder>
              options={ORDER_OPTIONS}
              value={order}
              onChange={changeOrder}
              style={styles.orderToggle}
              colors={{
                activeBackground: corporate,
                activeText: "white",
                inactiveBackground: surfaceInput,
                inactiveText: textMuted,
              }}
            />
          ) : null
        }
        contentContainerStyle={{
          paddingBottom: 100,
          gap: spacing.xl,
        }}
        renderItem={renderItem}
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
  counterText: {
    textAlign: "center",
  },
  orderToggle: {
    justifyContent: "center",
  },
  reportButton: {
    borderRadius: radii.md,
    justifyContent: "center",
    margin: spacing.md,
    padding: spacing.md,
    width: "50%",
  },
  urlButton: {
    borderRadius: radii.md,
    justifyContent: "center",
    margin: spacing.md,
    padding: spacing.md,
  },
});

export default AISearch;

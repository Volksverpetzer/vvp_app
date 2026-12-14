import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { Animated, View } from "react-native";
import type { TextInputInstance } from "react-native";

import { SafetyIcon, SearchIcon } from "#/components/Icons";
import NavBar from "#/components/bars/NavBar";
import UiEmptyState from "#/components/ui/UiEmptyState";
import UiTabIconLabel from "#/components/ui/UiTabIconLabel";
import UiTabView from "#/components/ui/UiTabView";
import Colors from "#/constants/Colors";
import Config from "#/constants/Config";
import { globalStyles } from "#/constants/GlobalStyles";
import { iconSizes } from "#/constants/IconSizes";
import { spacing } from "#/constants/Spacing";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import AISearch from "#/screens/Search/components/AISearch";
import AlgoliaSearchResults from "#/screens/Search/components/AlgoliaSearch";
import SearchHeader from "#/screens/Search/components/SearchHeader";
import SearchManager from "#/screens/Search/components/SearchManager";
import WpSearchResults from "#/screens/Search/components/WpSearch";

type SearchTab = "artikel" | "ai";

interface SearchContentProperties {
  search: string;
  searchParams: string;
  searchNonce: number;
  resultsLength: number | undefined;
  isLoading: boolean;
  setSearch: (value: string) => void;
  setSearchParams: (value: string) => void;
  setResultsLength: (length: number | undefined) => void;
  setIsLoading: (loading: boolean) => void;
  setSearchType: (type: "ai" | "artikel") => void;
  searchRef: RefObject<TextInputInstance>;
}

const SearchContent = ({
  search,
  searchParams,
  searchNonce,
  resultsLength,
  isLoading,
  setSearch,
  setSearchParams,
  setResultsLength,
  setIsLoading,
  setSearchType,
  searchRef,
}: SearchContentProperties) => {
  // Variants without an AI backend only offer the plain article search
  const AI_ENABLED = !!Config.aiUrl;
  const ArticleSearchResults = Config.algolia
    ? AlgoliaSearchResults
    : WpSearchResults;
  const [activeTab, setActiveTab] = useState<SearchTab>(
    AI_ENABLED && searchParams.includes("://") ? "ai" : "artikel",
  );

  const handleTabChange = useCallback(
    (tab: SearchTab) => {
      setActiveTab(tab);
      setSearchType(tab);
      // Clear URL-based searchParams when switching to Artikel so effectiveTab
      // resolves to the new activeTab instead of being locked to "ai".
      if (tab === "artikel" && searchParams.includes("://")) {
        setSearchParams("");
      }
    },
    [searchParams, setSearchType, setSearchParams],
  );

  useEffect(() => {
    if (AI_ENABLED && searchParams.includes("://")) {
      setActiveTab("ai");
      setSearchType("ai");
    }
  }, [AI_ENABLED, searchParams, setSearchType]);

  // Driven by whichever results list is showing; collapses the header's title
  const scrollOffsetY = useRef(new Animated.Value(0)).current;

  const colorScheme = useAppColorScheme();
  const backgroundColor = Colors[colorScheme].surface;
  const corporate = Colors[colorScheme].primary;

  const hasResults = searchParams.length >= 2;
  // Derive the rendered tab synchronously so URL submissions never flash the
  // Artikel branch before the useEffect fires and updates activeTab.
  const effectiveTab: SearchTab =
    AI_ENABLED && searchParams.includes("://") ? "ai" : activeTab;

  // A new list starts at the top, so expand the header again
  useEffect(() => {
    scrollOffsetY.setValue(0);
  }, [scrollOffsetY, effectiveTab, searchParams]);

  return (
    <View style={[globalStyles.container, { backgroundColor }]}>
      <SearchHeader
        scrollOffsetY={scrollOffsetY}
        search={search}
        setSearch={setSearch}
        setSearchParams={setSearchParams}
        searchRef={searchRef}
        resultsLength={resultsLength}
        isLoading={isLoading}
        showFaktenBot={effectiveTab === "ai"}
      />
      <View style={[globalStyles.content, { flex: 1 }]}>
        {/* Tab toggle */}
        {AI_ENABLED ? (
          <View
            style={{
              alignItems: "center",
              marginTop: -30,
              marginBottom: spacing.lg,
            }}
          >
            <UiTabView width={240}>
              <UiTabIconLabel
                icon={(color) => (
                  <SearchIcon color={color} size={iconSizes.md} />
                )}
                label="Artikel"
                isActive={effectiveTab === "artikel"}
                onPress={() => handleTabChange("artikel")}
                style={{ paddingVertical: spacing.md }}
              />
              <UiTabIconLabel
                icon={(color) => (
                  <SafetyIcon color={color} size={iconSizes.md} />
                )}
                label="KI-Faktenbot"
                isActive={effectiveTab === "ai"}
                onPress={() => handleTabChange("ai")}
                style={{ paddingVertical: spacing.md }}
              />
            </UiTabView>
          </View>
        ) : (
          <View style={{ height: spacing.lg }} />
        )}

        {effectiveTab === "artikel" &&
          (hasResults ? (
            <ArticleSearchResults
              searchString={searchParams}
              searchNonce={searchNonce}
              onResultsLength={setResultsLength}
              scrollOffsetY={scrollOffsetY}
            />
          ) : (
            <View style={{ flex: 1, justifyContent: "center" }}>
              <UiEmptyState
                testID="tutorial-artikel"
                icon={<SearchIcon color={corporate} />}
              >
                Suchbegriff eingeben, um Artikel zu finden
              </UiEmptyState>
            </View>
          ))}

        {effectiveTab === "ai" &&
          (hasResults ? (
            <AISearch
              setIsLoading={setIsLoading}
              search={searchParams}
              searchNonce={searchNonce}
              setResultsLength={setResultsLength}
              scrollOffsetY={scrollOffsetY}
            />
          ) : (
            <View style={{ flex: 1, justifyContent: "center" }}>
              <UiEmptyState
                testID="tutorial-ai"
                icon={<SafetyIcon color={corporate} />}
              >
                Frage, Begriff oder URL eingeben
              </UiEmptyState>
            </View>
          ))}
      </View>

      <NavBar />
    </View>
  );
};

const SearchScreen = () => {
  const parameters = useLocalSearchParams<{ tag: string }>();
  const tag: string | undefined = parameters?.tag;
  const searchReference = useRef<TextInputInstance>(null);

  // Focus the search input when the screen is focused (unless there's a tag)
  useFocusEffect(
    useCallback(() => {
      if (tag) return;
      const timer = setTimeout(() => {
        searchReference.current?.focus();
      }, 300);
      return () => clearTimeout(timer);
    }, [tag]),
  );

  return (
    <SearchManager initialSearch={tag}>
      {({
        search,
        searchParams,
        searchNonce,
        resultsLength,
        isLoading,
        setSearch,
        setSearchParams,
        setResultsLength,
        setIsLoading,
        setSearchType,
      }) => (
        <SearchContent
          search={search}
          searchParams={searchParams}
          searchNonce={searchNonce}
          resultsLength={resultsLength}
          isLoading={isLoading}
          setSearch={setSearch}
          setSearchParams={setSearchParams}
          setResultsLength={setResultsLength}
          setIsLoading={setIsLoading}
          setSearchType={setSearchType}
          searchRef={searchReference}
        />
      )}
    </SearchManager>
  );
};

export default SearchScreen;

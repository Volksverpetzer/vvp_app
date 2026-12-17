import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";

import { SearchIcon } from "#/components/Icons";
import { LogoBig } from "#/components/SvgIcons";
import AnimatedHeader from "#/components/animations/AnimatedHeader";
import UiPressable from "#/components/ui/UiPressable";
import UiText from "#/components/ui/UiText";
import TabScreenView from "#/components/views/TabScreenView";
import Colors from "#/constants/Colors";
import Config from "#/constants/Config";
import { fontFamily } from "#/constants/FontFamily";
import { INPUT_FONT_SIZE, globalStyles } from "#/constants/GlobalStyles";
import { iconSizes } from "#/constants/IconSizes";
import { spacing } from "#/constants/Spacing";
import { SettingsContext } from "#/helpers/provider/SettingsProvider";
import { getEnabledFeeds } from "#/helpers/utils/feeds";
import { isVolksverpetzer } from "#/helpers/utils/variant";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import { useTabBarClearance } from "#/hooks/useTabBarClearance";
import type { FeedProperties } from "#/screens/Home/components/Feed";
import Feed from "#/screens/Home/components/Feed";
import Fetcher from "#/screens/Home/fetchers/FeedFetcher";

import mimikamaLogo from "#assets/images/mimikama/logo_header.png";

const SEARCH_MAX_FONT_SCALE = 1.5;

/**
 * HomeScreen is the main feed view. It fetches multiple social feeds
 * and displays content with an animated header and search shortcut.
 *
 * Note: Share intent routing is handled by the dedicated /handle-share screen
 * (src/app/handle-share.tsx), which is routed via +native-intent.tsx.
 *
 * @returns React element for the home feed screen.
 */
const HomeScreen = () => {
  const { contentSettings } = useContext(SettingsContext);
  const scrollOffsetY = useRef(new Animated.Value(0)).current;
  const router = useRouter();
  const colorScheme = useAppColorScheme();
  const color = Colors[colorScheme].text;
  const corporate = Colors[colorScheme].primary;
  const backgroundColor = Colors[colorScheme].surface;
  // The feed scrolls under the native tab bar: without this the end of the
  // list (load-more spinner text, end-of-feed prompt) stays hidden behind it.
  const tabBarClearance = useTabBarClearance();

  // The feed comes back scrolled to the top after a reload (e.g. the feed
  // selection changed in the settings) without firing a scroll event, so the
  // header would otherwise stay collapsed above a list that starts at the top again.
  const resetScrollOffset = useCallback(
    () => scrollOffsetY.setValue(0),
    [scrollOffsetY],
  );

  const HEADER_HEIGHT = 220;
  const HEADER_MIN_HEIGHT = 110;

  const [feedprops, setFeedProperties] = useState<FeedProperties>({
    fetchers: [],
  });

  useEffect(() => {
    const enabled = getEnabledFeeds(Config.feeds);
    setFeedProperties({
      fetchers: enabled
        .filter((feed) => contentSettings[feed]?.value)
        .map((feed) => ({
          fetcher: Fetcher[feed],
          name: feed,
        })),
    });
  }, [contentSettings]);

  return (
    <TabScreenView>
      <AnimatedHeader
        title={
          isVolksverpetzer ? (
            <LogoBig color={color} style={{ marginLeft: spacing.xl }} />
          ) : (
            <View style={globalStyles.centered}>
              {/* eslint-disable-next-line @volksverpetzer/react-native-a11y/has-accessibility-hint -- non-interactive logo: the label names it, there is no action for a hint to explain. */}
              <Image
                accessibilityRole="header"
                source={mimikamaLogo}
                accessibilityLabel="Mimikama"
                contentFit="contain"
                // One color in both modes: the logo's own sage green, which
                // (unlike its dark slate half) stays readable on the dark
                // header too. Not a design token yet.
                tintColor="#79978B"
                style={{ width: 220, aspectRatio: 904 / 197 }}
              />
            </View>
          )
        }
        scrollOffsetY={scrollOffsetY}
        minHeight={HEADER_MIN_HEIGHT}
        maxHeight={HEADER_HEIGHT}
      >
        <UiPressable
          accessibilityRole="button"
          onPress={() => router.push("/search")}
          style={[
            globalStyles.row,
            globalStyles.input,
            { height: 50, backgroundColor: corporate },
          ]}
        >
          {/* The field sits in the fixed-height header, so its label grows
              only so far with the system font size instead of being cut */}
          <UiText
            maxFontSizeMultiplier={SEARCH_MAX_FONT_SCALE}
            numberOfLines={1}
            style={[
              globalStyles.whiteText,
              {
                flexShrink: 1,
                fontFamily: fontFamily.regular,
                fontSize: INPUT_FONT_SIZE,
              },
            ]}
          >
            Suche ...
          </UiText>
          <SearchIcon color="white" size={iconSizes.md} />
        </UiPressable>
      </AnimatedHeader>
      <View style={[globalStyles.container, { backgroundColor }]}>
        <Feed
          {...feedprops}
          key={0}
          showAnnouncements
          style={{
            paddingTop: HEADER_HEIGHT,
            paddingBottom: tabBarClearance,
            gap: spacing.xl,
          }}
          onScrollReset={resetScrollOffset}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollOffsetY } } }],
            {
              useNativeDriver: false,
            },
          )}
        />
      </View>
    </TabScreenView>
  );
};

export default HomeScreen;

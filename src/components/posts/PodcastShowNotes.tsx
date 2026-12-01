import RenderHtml from "@native-html/render";
import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import type { GestureResponderEvent } from "react-native";
import { useWindowDimensions } from "react-native";

import Colors from "#/constants/Colors";
import { fontFamily } from "#/constants/FontFamily";
import { CONTENT_LINE_HEIGHT } from "#/constants/FontSizes";
import { SOURCE_SANS_FONTS } from "#/constants/GlobalStyles";
import { spacing } from "#/constants/Spacing";
import { onLinkPress } from "#/helpers/Linking";
import { getTagStyles } from "#/helpers/utils/articleTagStyles";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import { classifyArticleLink } from "#/screens/Home/components/article/articleLinks";

const IGNORED_DOM_TAGS = ["img", "script", "iframe", "style"];

interface PodcastShowNotesProps {
  /** The episode's show notes as HTML (Podigee's content:encoded). */
  html: string;
  /** The episode page, used as the analytics context for link taps. */
  episodeLink?: string;
  /** Horizontal padding on each side, to size the text column. */
  horizontalPadding: number;
}

/**
 * The full show notes of a podcast episode (intro, sources, outro links)
 * rendered from HTML. Links open like links in an article: our own pages in
 * the app, everything else in the in-app browser.
 */
const PodcastShowNotes = ({
  html,
  episodeLink,
  horizontalPadding,
}: PodcastShowNotesProps) => {
  const router = useRouter();
  const colorScheme = useAppColorScheme();
  const { width } = useWindowDimensions();

  const tagsStyles = useMemo(() => {
    const styles = getTagStyles(colorScheme);
    // Show notes are one short paragraph per source: the article's wide
    // paragraph spacing and inset would spread them over several screens.
    return {
      ...styles,
      p: {
        ...styles.p,
        paddingLeft: 0,
        paddingRight: 0,
        paddingBottom: spacing.md,
      },
    };
  }, [colorScheme]);

  const baseStyle = useMemo(
    () => ({
      fontFamily: fontFamily.regular,
      lineHeight: CONTENT_LINE_HEIGHT,
      color: Colors[colorScheme].text,
    }),
    [colorScheme],
  );

  const renderersProps = useMemo(
    () => ({
      a: {
        onPress: (_event: GestureResponderEvent, href: string) => {
          const action = classifyArticleLink(href, episodeLink ?? "");
          if (action?.kind === "system") {
            Linking.openURL(action.href).catch((error) =>
              console.warn("Failed to open link:", action.href, error),
            );
          } else if (action?.kind === "web") {
            onLinkPress(action.href, router, episodeLink);
          }
        },
      },
    }),
    [episodeLink, router],
  );

  return (
    <RenderHtml
      source={{ html }}
      tagsStyles={tagsStyles}
      ignoredDomTags={IGNORED_DOM_TAGS}
      systemFonts={SOURCE_SANS_FONTS}
      contentWidth={width - 2 * horizontalPadding}
      baseStyle={baseStyle}
      renderersProps={renderersProps}
      // See Body.tsx: only tagsStyles/baseStyle style this, never the
      // engine's own (unversioned) default stylesheet.
      enableUserAgentStyles={false}
    />
  );
};

export default PodcastShowNotes;

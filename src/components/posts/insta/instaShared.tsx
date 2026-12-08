import { View } from "react-native";

import UiPressable from "#/components/ui/UiPressable";
import UiText from "#/components/ui/UiText";
import {
  POST_PADDING_HORIZONTAL,
  globalStyles,
} from "#/constants/GlobalStyles";
import { spacing } from "#/constants/Spacing";
import { useLinkColor } from "#/hooks/useAppColorScheme";

const INSTAGRAM_PATHS = /^https:\/\/www\.instagram\.com\/(?:p|reel)\//;

/**
 * The app's own link to an Instagram post or Reel (wpUrl/insta/<code>/),
 * used for analytics and as the base for links in the caption.
 */
export const toAppInstaUrl = (permalink: string, wpUrl: string): string =>
  permalink.replace(INSTAGRAM_PATHS, `${wpUrl}/insta/`);

/** Length of the caption shown on feed cards. */
export const CAPTION_EXCERPT_LENGTH = 70;

export const captionExcerpt = (caption?: string): string =>
  caption?.slice(0, CAPTION_EXCERPT_LENGTH) ?? "";

/** The caption excerpt and "mehr" under an Instagram feed card. */
export const InstaCaptionTeaser = ({
  caption,
  onPress,
}: {
  caption?: string;
  onPress: () => void;
}) => {
  const linkColor = useLinkColor();
  return (
    <UiPressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      style={{
        paddingHorizontal: POST_PADDING_HORIZONTAL,
        paddingBottom: spacing.md,
        opacity: 1,
      }}
    >
      <UiText size="base">{captionExcerpt(caption)}…</UiText>
      <View style={[globalStyles.row, { justifyContent: "flex-end" }]}>
        <UiText size="base" style={{ color: linkColor }}>
          mehr
        </UiText>
      </View>
    </UiPressable>
  );
};

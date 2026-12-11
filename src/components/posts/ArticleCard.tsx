import { Image } from "expo-image";
import type { ReactNode } from "react";
import React, { useMemo } from "react";
import type { DimensionValue, TextStyle } from "react-native";
import { View } from "react-native";

import ReadingProgressBar from "#/components/progress/ReadingProgressBar";
import Typography from "#/components/ui/Typography";
import UiBadge from "#/components/ui/UiBadge";
import UiPressable from "#/components/ui/UiPressable";
import UiSpace from "#/components/ui/UiSpace";
import UiSpinner from "#/components/ui/UiSpinner";
import UiText from "#/components/ui/UiText";
import { radii } from "#/constants/BorderRadius";
import Colors from "#/constants/Colors";
import { elevation } from "#/constants/Elevation";
import {
  CARD_CONTENT_GAP,
  DEFAULT_IMAGE_ASPECT_RATIO,
  POST_PADDING_HORIZONTAL,
  globalStyles,
} from "#/constants/GlobalStyles";
import { spacing } from "#/constants/Spacing";
import { AppImages } from "#/helpers/AppImages";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import { useFeedDimensions } from "#/hooks/useFeedDimensions";
import type { ImageCredit } from "#/types";

import ImageCreditBadge from "./ImageCreditBadge";

const categoryTextStyle: TextStyle[] = [
  globalStyles.pillLabel,
  globalStyles.whiteText,
  { textAlign: "right" },
];

interface ArticleCardProperties {
  title: string;
  meta: string;
  /** Text below the title block: the article's blurb, or another excerpt. */
  excerpt?: string;
  /** Clamp the excerpt to this many lines. */
  excerptLines?: number;
  /**
   * Lead image. An empty string shows the loading placeholder (the image is
   * still being fetched); null leaves the image area out.
   */
  imageUrl: string | null;
  imageCredit?: ImageCredit;
  onImageError?: () => void;
  /** Reading progress under the image; the bar is left out when undefined. */
  progress?: DimensionValue;
  /** Label of the badge in the top left corner (category or source). */
  badge?: { label: string; color: "primary" | "pruefpunkt" };
  /** Content of the badge in the top right corner, e.g. the view counter. */
  topRight?: ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
  elevated?: boolean;
}

/**
 * The look of an article in the home feed: image, title, meta line and
 * blurb. ArticlePost fills it from a WordPress article; the AI search uses it
 * for its hits, so both look the same.
 */
const ArticleCard = ({
  title,
  meta,
  excerpt,
  excerptLines,
  imageUrl,
  imageCredit,
  onImageError,
  progress,
  badge,
  topRight,
  onPress,
  onLongPress,
  elevated = false,
}: ArticleCardProperties) => {
  const colorScheme = useAppColorScheme();
  // Matches --vvp-accent, the progress-bar color used on the crowdfunding site.
  const progressColor = Colors[colorScheme].accent;
  const { width } = useFeedDimensions();
  const height = useMemo(() => DEFAULT_IMAGE_ASPECT_RATIO * width, [width]);

  const containerStyle = useMemo(
    () => ({
      paddingBottom: excerpt ? spacing.xl : spacing.md,
      backgroundColor: Colors[colorScheme].background,
      ...(elevated && {
        borderRadius: radii.lg,
        overflow: "hidden" as const,
        borderWidth: 1,
        borderColor: Colors[colorScheme].surface,
      }),
    }),
    [colorScheme, elevated, excerpt],
  );

  const elevatedWrapperStyle = useMemo(() => {
    if (!elevated) return;
    const isDark = colorScheme === "dark";
    const shadowRgb = isDark ? "255, 255, 255" : "0, 0, 0";
    const shadowOpacity = isDark ? 0.12 : elevation.xs.opacity;
    return {
      borderRadius: radii.lg,
      boxShadow: `0px ${elevation.xs.offsetY}px ${elevation.xs.blur}px rgba(${shadowRgb}, ${shadowOpacity})`,
      elevation: elevation.xs.android,
    };
  }, [elevated, colorScheme]);

  const imageStyle = useMemo(
    () => ({
      left: 0,
      top: 0,
      width: "100%" as const,
      height,
    }),
    [height],
  );

  const content = (
    <UiPressable
      accessibilityRole="button"
      style={{ padding: 0, flex: 1 }}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      <View style={containerStyle}>
        {imageUrl !== null && (
          // Relative wrapper so the credit badge anchors to the thumbnail
          // rather than the bottom of the whole card.
          <View style={{ position: "relative" }}>
            <Image
              style={imageStyle}
              source={{ uri: imageUrl }}
              placeholder={AppImages.loadingAnimation}
              contentFit="cover"
              onError={onImageError}
            />
            {!imageUrl && !AppImages.loadingAnimation && (
              <UiSpinner
                containerStyle={{
                  position: "absolute",
                  height,
                  top: 0,
                  left: 0,
                }}
              />
            )}
            <ImageCreditBadge credit={imageCredit} position="bottomRight" />
          </View>
        )}
        {progress !== undefined && (
          <ReadingProgressBar
            testID="article-progress-bar"
            progress={progress}
            height={4}
            color={progressColor}
          />
        )}
        <UiSpace size={spacing.md} />
        <View
          style={{
            gap: CARD_CONTENT_GAP,
            paddingHorizontal: POST_PADDING_HORIZONTAL,
          }}
        >
          <Typography type="cardTitle">{title}</Typography>
          <Typography type="meta">{meta}</Typography>
        </View>
        <UiSpace size={spacing.md} />
        {badge && (
          <UiBadge position="topLeft" color={badge.color}>
            <UiText style={categoryTextStyle}>{badge.label}</UiText>
          </UiBadge>
        )}
        {topRight && (
          <UiBadge position="topRight" color="accent">
            {topRight}
          </UiBadge>
        )}
        {excerpt ? (
          <UiText
            size="base"
            numberOfLines={excerptLines}
            style={{
              paddingHorizontal: POST_PADDING_HORIZONTAL,
            }}
          >
            {excerpt}
          </UiText>
        ) : null}
      </View>
    </UiPressable>
  );

  if (elevated) {
    return <View style={elevatedWrapperStyle}>{content}</View>;
  }

  return content;
};

export default React.memo(ArticleCard);

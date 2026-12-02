import { Image } from "expo-image";
import type { ImageSource } from "expo-image";

import UiPressable from "#/components/ui/UiPressable";
import { radii } from "#/constants/BorderRadius";

// All button images (PayPal, Steady, shop) are 561×93. Size the box to
// match: a 220×40 box with the default "cover" fit cropped ~10dp off each
// side, cutting into logos that reach the image edge.
const BUTTON_IMAGE_ASPECT_RATIO = 561 / 93;

interface UiImageButtonProperties {
  source: ImageSource;
  onPress: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/**
 * Pressable payment/partner logo (PayPal, Steady, shop badges). For a
 * labeled call-to-action button, use {@link UiButton} instead.
 */
const UiImageButton = ({
  source,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: UiImageButtonProperties) => (
  <UiPressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    accessibilityHint={accessibilityHint}
    onPress={onPress}
  >
    <Image
      source={source}
      contentFit="contain"
      style={{
        height: 40,
        aspectRatio: BUTTON_IMAGE_ASPECT_RATIO,
        borderRadius: radii.xs,
      }}
    />
  </UiPressable>
);

export default UiImageButton;

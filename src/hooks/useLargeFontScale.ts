import { useWindowDimensions } from "react-native";

/** iOS "XXXL", the largest non-accessibility size, is about 1.35 */
export const LARGE_FONT_SCALE = 1.3;

/**
 * True when the system font size is set above the regular range (iOS
 * accessibility sizes, Android 1.5× and up). Rows of buttons or labels that
 * only fit side by side at normal sizes switch to stacking here instead of
 * squeezing words letter by letter.
 */
export const useLargeFontScale = () => {
  const { fontScale } = useWindowDimensions();
  return fontScale > LARGE_FONT_SCALE;
};

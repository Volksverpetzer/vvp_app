import type { PressableProps, StyleProp, ViewStyle } from "react-native";
import { StyleSheet } from "react-native";

import UiPressable from "#/components/ui/UiPressable";
import UiText from "#/components/ui/UiText";
import { radii } from "#/constants/BorderRadius";
import Colors from "#/constants/Colors";
import { spacing } from "#/constants/Spacing";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";

/** Same split as the design system's web `Button`: `color` + `variant`. */
export type UiButtonColor = "primary" | "accent";
/**
 * Emphasis, from most to least: `solid` (filled with the color), `tonal`
 * (a pale tint of it with normal text), `outline`.
 */
export type UiButtonVariant = "solid" | "tonal" | "outline";
export type UiButtonShape = "rounded" | "pill";

interface UiButtonProperties {
  label: string;
  onPress: PressableProps["onPress"];
  /**
   * `primary` — corporate color.
   * `accent` — brand accent color, for a standalone hero CTA.
   */
  color?: UiButtonColor;
  /**
   * `solid` (default) for the main action; `tonal` for a low-emphasis
   * action paired with a solid one (e.g. dismiss next to confirm);
   * `outline` for a bordered secondary action.
   */
  variant?: UiButtonVariant;
  /** `rounded` (default, `radii.md`) or `pill` (`radii.full`) for hero CTAs. */
  shape?: UiButtonShape;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Shared call-to-action button: a centered bold label on a colored,
 * rounded surface. Not for an icon-only circular button — that sizes its
 * radius from its own dimensions instead, see the note on {@link radii}.
 */
const UiButton = ({
  label,
  onPress,
  color = "primary",
  variant = "solid",
  shape = "rounded",
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  style,
}: UiButtonProperties) => {
  const colorScheme = useAppColorScheme();
  const palette = Colors[colorScheme];
  const isAccent = color === "accent";
  const fill = isAccent ? palette.accent : palette.primary;
  const tint = isAccent ? palette.surfaceAccent : palette.surface;
  // linkText / accentText: the colors as text, readable on the page.
  const line = isAccent ? palette.accentText : palette.linkText;

  const backgroundColor = disabled
    ? palette.surfaceDisabled
    : variant === "solid"
      ? fill
      : variant === "tonal"
        ? tint
        : "transparent";
  const textColor =
    variant === "solid"
      ? palette.onPrimary
      : variant === "tonal"
        ? palette.text
        : line;
  const outline: ViewStyle =
    variant === "outline"
      ? {
          borderWidth: 2,
          borderColor: disabled ? palette.surfaceDisabled : line,
        }
      : {};

  return (
    <UiPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.base,
        {
          backgroundColor,
          borderRadius: shape === "pill" ? radii.full : radii.md,
        },
        outline,
        style,
      ]}
    >
      <UiText
        size="base"
        bold
        style={{ color: textColor, textAlign: "center" }}
      >
        {label}
      </UiText>
    </UiPressable>
  );
};

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
});

export default UiButton;

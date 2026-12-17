import type { ReactElement } from "react";
import { Animated, StyleSheet } from "react-native";
import type { StyleProp, TextStyle, ViewStyle } from "react-native";

import UiPressable from "#/components/ui/UiPressable";
import Colors from "#/constants/Colors";
import { globalStyles } from "#/constants/GlobalStyles";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";

interface UiTabIconLabelProps {
  icon: (color: string) => ReactElement;
  label: string;
  isActive: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  animatedLabelHeight?: Animated.AnimatedInterpolation<number>;
  animatedLabelOpacity?: Animated.AnimatedInterpolation<number>;
}

/**
 * The tabs share a narrow, fixed-width switcher in a fixed-height header, so
 * their labels grow only this much with the system font size. A wrapper that
 * animates the label's height has to allow for it (see personal.tsx).
 */
export const TAB_LABEL_MAX_FONT_SCALE = 1.3;

const labelTextProps = {
  maxFontSizeMultiplier: TAB_LABEL_MAX_FONT_SCALE,
  numberOfLines: 1,
} as const;

const labelBaseStyle: TextStyle = {
  ...StyleSheet.flatten(globalStyles.pillLabel),
  alignSelf: "center",
};

const UiTabIconLabel = ({
  icon,
  label,
  isActive,
  onPress,
  style,
  animatedLabelHeight,
  animatedLabelOpacity,
}: UiTabIconLabelProps) => {
  const colorScheme = useAppColorScheme();
  const contentColor = isActive
    ? Colors[colorScheme].onPrimary
    : Colors[colorScheme].textMuted;
  const backgroundColor = isActive
    ? Colors[colorScheme].primary
    : Colors[colorScheme].surfaceInput;

  return (
    <UiPressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityHint={`Wechselt zum Tab ${label}`}
      accessibilityState={{ selected: isActive }}
      onPress={onPress}
      style={[
        {
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: backgroundColor,
        },
        style,
      ]}
    >
      {icon(contentColor)}
      {animatedLabelHeight != null ? (
        <Animated.View
          style={{ height: animatedLabelHeight, overflow: "hidden" }}
        >
          <Animated.Text
            {...labelTextProps}
            style={[
              labelBaseStyle,
              { color: contentColor, opacity: animatedLabelOpacity },
            ]}
          >
            {label}
          </Animated.Text>
        </Animated.View>
      ) : (
        <Animated.Text
          {...labelTextProps}
          style={[labelBaseStyle, { color: contentColor }]}
        >
          {label}
        </Animated.Text>
      )}
    </UiPressable>
  );
};

export default UiTabIconLabel;

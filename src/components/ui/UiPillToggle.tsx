import { StyleSheet, View } from "react-native";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";

import UiPressable from "#/components/ui/UiPressable";
import UiText from "#/components/ui/UiText";
import { radii } from "#/constants/BorderRadius";
import { globalStyles } from "#/constants/GlobalStyles";
import { spacing } from "#/constants/Spacing";

export type PillToggleOption<K extends string> = { key: K; label: string };

export type PillToggleColors = {
  activeBackground: ColorValue;
  activeText: ColorValue;
  inactiveBackground: ColorValue;
  inactiveText: ColorValue;
};

interface UiPillToggleProperties<K extends string> {
  options: readonly PillToggleOption<K>[];
  value: K;
  onChange: (key: K) => void;
  colors: PillToggleColors;
  style?: StyleProp<ViewStyle>;
}

/**
 * A row of pills of which exactly one is selected, e.g. the topic picker on
 * the contact screen or the metric switch of the region map.
 */
const UiPillToggle = <K extends string>({
  options,
  value,
  onChange,
  colors,
  style,
}: UiPillToggleProperties<K>) => (
  <View style={[styles.container, style]}>
    {options.map(({ key, label }) => {
      const active = key === value;
      return (
        <UiPressable
          key={key}
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
          onPress={() => onChange(key)}
          style={[
            styles.pill,
            {
              backgroundColor: active
                ? colors.activeBackground
                : colors.inactiveBackground,
            },
          ]}
        >
          <UiText
            style={[
              globalStyles.pillLabel,
              { color: active ? colors.activeText : colors.inactiveText },
            ]}
          >
            {label}
          </UiText>
        </UiPressable>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  pill: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});

export default UiPillToggle;

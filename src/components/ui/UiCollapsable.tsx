import type { ReactNode } from "react";
import { useRef, useState } from "react";
import type { ColorValue } from "react-native";
import { Animated, StyleSheet, View } from "react-native";

import { ChevronIcon } from "#/components/Icons";
import Typography from "#/components/ui/Typography";
import UiPressable from "#/components/ui/UiPressable";
import { radii } from "#/constants/BorderRadius";
import Colors from "#/constants/Colors";
import { iconSizes } from "#/constants/IconSizes";
import { spacing } from "#/constants/Spacing";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";

interface UiCollapsableProps {
  title: string;
  defaultOpen?: boolean;
  onToggle?: (open: boolean) => void;
  children?: ReactNode;
  icon?: ReactNode;
  cardBackground?: ColorValue;
  borderRadius?: number;
}

const UiCollapsable = ({
  title,
  defaultOpen = false,
  onToggle,
  children,
  icon,
  cardBackground,
  borderRadius = radii.xl,
}: UiCollapsableProps) => {
  const [open, setOpen] = useState(defaultOpen);
  const fadeAnim = useRef(new Animated.Value(defaultOpen ? 1 : 0)).current;

  const colorScheme = useAppColorScheme();
  const textColor = Colors[colorScheme].text;
  const resolvedCardBg = cardBackground ?? Colors[colorScheme].background;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    onToggle?.(next);
    Animated.timing(fadeAnim, {
      toValue: next ? 1 : 0,
      duration: 250,
      useNativeDriver: true,
    }).start();
  };

  return (
    <View
      style={{
        paddingHorizontal: spacing.xl,
        borderRadius,
        overflow: "hidden",
      }}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: resolvedCardBg, opacity: fadeAnim },
          { pointerEvents: "none" },
        ]}
      />
      <UiPressable
        accessibilityRole="button"
        onPress={toggle}
        style={styles.header}
      >
        <View style={styles.title}>
          {icon}
          <Typography type="heading" style={styles.titleText}>
            {title}
          </Typography>
        </View>
        <ChevronIcon
          direction={open ? "up" : "down"}
          size={iconSizes.md}
          color={textColor}
        />
      </UiPressable>
      {open && <View style={styles.content}>{children}</View>}
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  // The title takes the row's free space and wraps there, so at large
  // system font sizes it can't push the chevron off the screen
  title: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  titleText: {
    flexShrink: 1,
  },
  content: {
    paddingTop: spacing.xs,
  },
});

export default UiCollapsable;

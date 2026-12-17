import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import { Animated, StyleSheet } from "react-native";

import UiTabIconLabel, {
  TAB_LABEL_MAX_FONT_SCALE,
} from "#/components/ui/UiTabIconLabel";

// useAppColorScheme → "light", expo-constants colors mocked globally in jest-setup.ts
// light scheme from jest-setup: onPrimary="#3893C0", textMuted="#aaa", surfaceInput="#BADDE8", primary="#1b7194"

const makeIcon = () => jest.fn((_color: string) => null);

describe("UiTabIconLabel", () => {
  it("renders the label text", async () => {
    const { getByText } = await render(
      <UiTabIconLabel
        icon={makeIcon()}
        label="Favoriten"
        isActive={false}
        onPress={jest.fn()}
      />,
    );
    expect(getByText("Favoriten")).toBeTruthy();
  });

  it("caps the label's growth with the system font size and keeps it on one line", async () => {
    const animatedHeight = new Animated.Value(19);
    const { getByText } = await render(
      <>
        <UiTabIconLabel
          icon={makeIcon()}
          label="Favoriten"
          isActive={false}
          onPress={jest.fn()}
        />
        <UiTabIconLabel
          icon={makeIcon()}
          label="Quellen"
          isActive={false}
          onPress={jest.fn()}
          animatedLabelHeight={animatedHeight.interpolate({
            inputRange: [0, 1],
            outputRange: [0, 1],
          })}
        />
      </>,
    );
    for (const label of ["Favoriten", "Quellen"]) {
      expect(getByText(label).props).toMatchObject({
        maxFontSizeMultiplier: TAB_LABEL_MAX_FONT_SCALE,
        numberOfLines: 1,
      });
    }
  });

  it("calls onPress when the tab is pressed", async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(
      <UiTabIconLabel
        icon={makeIcon()}
        label="Favoriten"
        isActive={false}
        onPress={onPress}
      />,
    );
    await fireEvent.press(getByRole("tab"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  describe("accessibility", () => {
    it("exposes the label as accessibilityLabel", async () => {
      const { getByLabelText } = await render(
        <UiTabIconLabel
          icon={makeIcon()}
          label="Favoriten"
          isActive={false}
          onPress={jest.fn()}
        />,
      );
      expect(getByLabelText("Favoriten")).toBeTruthy();
    });

    it("marks the tab as selected when active", async () => {
      const { getByRole } = await render(
        <UiTabIconLabel
          icon={makeIcon()}
          label="Favoriten"
          isActive={true}
          onPress={jest.fn()}
        />,
      );
      expect(getByRole("tab", { selected: true })).toBeTruthy();
    });

    it("marks the tab as not selected when inactive", async () => {
      const { getByRole } = await render(
        <UiTabIconLabel
          icon={makeIcon()}
          label="Favoriten"
          isActive={false}
          onPress={jest.fn()}
        />,
      );
      expect(getByRole("tab", { selected: false })).toBeTruthy();
    });
  });

  describe("icon color", () => {
    it("passes onPrimary color to icon when active", async () => {
      const icon = makeIcon();
      await render(
        <UiTabIconLabel
          icon={icon}
          label="Favoriten"
          isActive={true}
          onPress={jest.fn()}
        />,
      );
      expect(icon).toHaveBeenCalledWith("#3893C0");
    });

    it("passes textMuted color to icon when inactive", async () => {
      const icon = makeIcon();
      await render(
        <UiTabIconLabel
          icon={icon}
          label="Favoriten"
          isActive={false}
          onPress={jest.fn()}
        />,
      );
      expect(icon).toHaveBeenCalledWith("#aaa");
    });
  });

  describe("background color", () => {
    it("uses primary background when active", async () => {
      const { toJSON } = await render(
        <UiTabIconLabel
          icon={makeIcon()}
          label="Favoriten"
          isActive={true}
          onPress={jest.fn()}
        />,
      );
      const root = toJSON() as any;
      const combined = StyleSheet.flatten(root.props.style);
      expect(combined.backgroundColor).toBe("#1b7194");
    });

    it("uses surfaceInput background when inactive", async () => {
      const { toJSON } = await render(
        <UiTabIconLabel
          icon={makeIcon()}
          label="Favoriten"
          isActive={false}
          onPress={jest.fn()}
        />,
      );
      const root = toJSON() as any;
      const combined = StyleSheet.flatten(root.props.style);
      expect(combined.backgroundColor).toBe("#BADDE8");
    });
  });

  describe("label rendering", () => {
    it("renders a static Animated.Text when no animation props are given", async () => {
      const { getByText } = await render(
        <UiTabIconLabel
          icon={makeIcon()}
          label="Quellen"
          isActive={false}
          onPress={jest.fn()}
        />,
      );
      expect(getByText("Quellen")).toBeTruthy();
    });

    it("renders an animated label container when animatedLabelHeight is provided", async () => {
      const animatedHeight = new Animated.Value(20).interpolate({
        inputRange: [0, 1],
        outputRange: [20, 0],
      });
      const animatedOpacity = new Animated.Value(1).interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0],
      });
      const { getByText } = await render(
        <UiTabIconLabel
          icon={makeIcon()}
          label="Quellen"
          isActive={false}
          onPress={jest.fn()}
          animatedLabelHeight={animatedHeight}
          animatedLabelOpacity={animatedOpacity}
        />,
      );
      expect(getByText("Quellen")).toBeTruthy();
    });
  });
});

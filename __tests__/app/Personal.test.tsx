import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import React from "react";

import PersonalTab from "#/app/(tabs)/personal";
import { isPostVisible } from "#/helpers/feedVisibility";

jest.mock("expo-router", () => ({
  useFocusEffect: jest.fn(),
}));

jest.mock("#/components/animations/AnimatedHeader", () => {
  const { View } = require("react-native");
  return jest.fn(({ children }: any) => <View>{children}</View>);
});

jest.mock("#/constants/Colors", () => ({
  light: {
    primary: "#1b7194",
    surface: "#E2F0F5",
    textMuted: "#aaa",
    onPrimary: "#3893C0",
    surfaceInput: "#bbb",
    text: "#111",
  },
}));

jest.mock("#/helpers/provider/BadgeProvider", () => ({
  updateBadgeState: jest.fn(),
}));

// Places one favorite 100–400 in the scroll content, as MyFavs reports it.
jest.mock("#/screens/PersonalTab/components/MyFavs", () => {
  const { Text } = require("react-native");
  const { useEffect } = require("react");
  return jest.fn(({ visibility }: any) => {
    useEffect(() => {
      visibility?.onContainerLayout(100);
      visibility?.onItemLayout("fav1", { y: 0, height: 300 });
    }, [visibility]);
    return <Text>MyFavs</Text>;
  });
});

jest.mock("#/screens/PersonalTab/components/MySources", () => {
  const { Text } = require("react-native");
  return jest.fn(() => <Text>MySources</Text>);
});

jest.mock("react-native-gesture-handler", () => {
  const { View } = require("react-native");
  return {
    ScrollView: jest.fn(({ children, onLayout, onScroll }: any) => (
      <View testID="personal-scroll" onLayout={onLayout} onScroll={onScroll}>
        {children}
      </View>
    )),
  };
});

jest.mock("@react-native-vector-icons/lucide/static", () => ({
  default: jest.fn(() => null),
  __esModule: true,
}));

describe("PersonalTab", () => {
  it("renders Favoriten and Quellen tab buttons", async () => {
    const { getByRole } = await render(<PersonalTab />);
    expect(getByRole("tab", { name: "Favoriten" })).toBeTruthy();
    expect(getByRole("tab", { name: "Quellen" })).toBeTruthy();
  });

  it("shows MyFavs by default", async () => {
    const { getByText } = await render(<PersonalTab />);
    expect(getByText("MyFavs")).toBeTruthy();
  });

  it("switches to MySources when Quellen tab is pressed", async () => {
    const { getByRole, getByText, queryByText } = await render(<PersonalTab />);
    await fireEvent.press(getByRole("tab", { name: "Quellen" }));
    expect(getByText("MySources")).toBeTruthy();
    expect(queryByText("MyFavs")).toBeNull();
  });

  it("switches back to MyFavs when Favoriten tab is pressed", async () => {
    const { getByRole, getByText, queryByText } = await render(<PersonalTab />);
    await fireEvent.press(getByRole("tab", { name: "Quellen" }));
    await fireEvent.press(getByRole("tab", { name: "Favoriten" }));
    expect(getByText("MyFavs")).toBeTruthy();
    expect(queryByText("MySources")).toBeNull();
  });

  it("marks a favorite invisible once it is scrolled out of the viewport", async () => {
    const { getByTestId, unmount } = await render(<PersonalTab />);
    const scrollView = getByTestId("personal-scroll");

    await fireEvent(scrollView, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 500 } },
    });
    expect(isPostVisible("fav1")).toBe(true);

    await fireEvent.scroll(scrollView, {
      nativeEvent: { contentOffset: { x: 0, y: 450 } },
    });
    expect(isPostVisible("fav1")).toBe(false);

    await fireEvent.scroll(scrollView, {
      nativeEvent: { contentOffset: { x: 0, y: 200 } },
    });
    expect(isPostVisible("fav1")).toBe(true);

    await unmount();
    expect(isPostVisible("fav1")).toBe(false);
  });
});

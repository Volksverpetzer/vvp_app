import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import React from "react";

import UiImageButton from "#/components/ui/UiImageButton";

jest.mock("expo-image", () => ({
  Image: jest.fn(() => null),
}));

describe("UiImageButton", () => {
  const source = { uri: "https://example.com/button.png" };

  it("has button accessibility role", async () => {
    const { getByRole } = await render(
      <UiImageButton source={source} onPress={jest.fn()} />,
    );
    expect(getByRole("button")).toBeTruthy();
  });

  it("calls onPress when pressed", async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(
      <UiImageButton source={source} onPress={onPress} />,
    );
    await fireEvent.press(getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("shows the whole image instead of cropping it", async () => {
    const { Image } = jest.requireMock<{ Image: jest.Mock }>("expo-image");
    Image.mockClear();
    await render(<UiImageButton source={source} onPress={jest.fn()} />);
    const props = Image.mock.calls[0][0] as {
      contentFit: string;
      style: { height: number; aspectRatio: number };
    };
    expect(props.contentFit).toBe("contain");
    expect(props.style.height).toBe(40);
    expect(props.style.aspectRatio).toBeCloseTo(561 / 93);
  });

  it("exposes accessibilityLabel", async () => {
    const { getByLabelText } = await render(
      <UiImageButton
        source={source}
        onPress={jest.fn()}
        accessibilityLabel="Donate via PayPal"
        accessibilityHint="Opens PayPal in the browser"
      />,
    );
    expect(getByLabelText("Donate via PayPal")).toBeTruthy();
  });
});

import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import React from "react";

import type { UiButtonColor, UiButtonVariant } from "#/components/ui/UiButton";
import UiButton from "#/components/ui/UiButton";
import Colors from "#/constants/Colors";

describe("UiButton", () => {
  it("has button accessibility role and renders the label", async () => {
    const { getByRole, getByText } = await render(
      <UiButton label="Alles klar" onPress={jest.fn()} />,
    );
    expect(getByRole("button")).toBeTruthy();
    expect(getByText("Alles klar")).toBeTruthy();
  });

  it("calls onPress when pressed", async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(
      <UiButton label="Senden" onPress={onPress} />,
    );
    await fireEvent.press(getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("does not call onPress when disabled", async () => {
    const onPress = jest.fn();
    const { getByRole } = await render(
      <UiButton label="Senden" onPress={onPress} disabled />,
    );
    await fireEvent.press(getByRole("button"));
    expect(onPress).not.toHaveBeenCalled();
  });

  it("falls back to the label for accessibilityLabel", async () => {
    const { getByLabelText } = await render(
      <UiButton label="Schreib uns" onPress={jest.fn()} />,
    );
    expect(getByLabelText("Schreib uns")).toBeTruthy();
  });

  const flatten = (style: unknown): Record<string, unknown> => {
    const parts = Array.isArray(style) ? style.flat(Infinity) : [style];
    return Object.assign({}, ...parts.filter(Boolean));
  };
  const { light } = Colors;

  it.each([
    ["primary", "solid", light.primary, light.onPrimary, undefined],
    ["accent", "solid", light.accent, light.onPrimary, undefined],
    ["primary", "tonal", light.surface, light.text, undefined],
    ["accent", "tonal", light.surfaceAccent, light.text, undefined],
    ["primary", "outline", "transparent", light.linkText, light.linkText],
    ["accent", "outline", "transparent", light.accentText, light.accentText],
  ] as [UiButtonColor, UiButtonVariant, string, string, string | undefined][])(
    "%s %s: background, text and border colors",
    async (color, variant, background, text, border) => {
      const { getByRole, getByText } = await render(
        <UiButton
          label="Los"
          color={color}
          variant={variant}
          onPress={jest.fn()}
        />,
      );
      const box = flatten(getByRole("button").props.style);
      expect(box.backgroundColor).toBe(background);
      expect(box.borderColor).toBe(border);
      expect(flatten(getByText("Los").props.style).color).toBe(text);
    },
  );

  it("defaults to primary solid", async () => {
    const { getByRole } = await render(
      <UiButton label="Los" onPress={jest.fn()} />,
    );
    expect(flatten(getByRole("button").props.style).backgroundColor).toBe(
      light.primary,
    );
  });
});

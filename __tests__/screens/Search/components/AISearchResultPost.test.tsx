import { act, fireEvent, render } from "@testing-library/react-native";
import { Image } from "expo-image";
import React from "react";

import { onLinkPress } from "#/helpers/Linking";
import { onShare } from "#/helpers/Sharing";
import AISearchResultPost, {
  formatAIExcerpt,
} from "#/screens/Search/components/AISearchResultPost";

jest.mock("expo-image", () => ({ Image: jest.fn(() => null) }));
jest.mock("expo-router", () => ({ useRouter: jest.fn(() => ({})) }));
jest.mock("#/helpers/Linking", () => ({ onLinkPress: jest.fn() }));
jest.mock("#/helpers/Sharing", () => ({ onShare: jest.fn() }));
jest.mock("expo-linking", () => ({
  parse: (url: string) => ({ hostname: new URL(url).hostname }),
}));
jest.mock("#/hooks/useAppColorScheme", () => ({
  useAppColorScheme: jest.fn(() => "light"),
}));

describe("formatAIExcerpt", () => {
  it("puts the passage between ellipses", () => {
    expect(formatAIExcerpt("mitten im Text.")).toBe("… mitten im Text. …");
  });

  it("strips tags, decodes entities and collapses whitespace", () => {
    expect(formatAIExcerpt("<p>Fakten &amp;\n\n  Zahlen</p>")).toBe(
      "… Fakten & Zahlen …",
    );
  });

  it("doesn't double up ellipses already in the passage", () => {
    expect(formatAIExcerpt("...am Anfang und am Ende…")).toBe(
      "… am Anfang und am Ende …",
    );
  });

  it("returns an empty string for an empty passage", () => {
    expect(formatAIExcerpt("  <br/> ")).toBe("");
  });
});

describe("AISearchResultPost", () => {
  const item = {
    url: "https://volksverpetzer.de/analyse/x/" as const,
    title: "Mord &amp; Statistik",
    text: "die Zahlen steigen",
    date: "2026-07-06T12:00:00+00:00",
  };

  it("shows title, host · date and the found passage instead of a blurb", async () => {
    const { getByText } = await render(<AISearchResultPost item={item} />);

    expect(getByText("Mord & Statistik")).toBeTruthy();
    expect(getByText("volksverpetzer.de · 6.7.2026")).toBeTruthy();
    expect(getByText("… die Zahlen steigen …")).toBeTruthy();
  });

  it("opens the article on press", async () => {
    const { getByRole } = await render(<AISearchResultPost item={item} />);

    await fireEvent.press(getByRole("button"));
    expect(onLinkPress).toHaveBeenCalledWith(item.url, {});
  });

  it("shares the article on long press", async () => {
    const { getByRole } = await render(<AISearchResultPost item={item} />);

    await fireEvent(getByRole("button"), "longPress");
    expect(onShare).toHaveBeenCalledWith(item.url, {
      location: "longPressPost",
    });
  });

  it("drops the image area when the image fails to load", async () => {
    const MockedImage = Image as unknown as jest.Mock;
    const withImage = { ...item, image: "https://example.org/x.png" as const };
    const { rerender } = await render(<AISearchResultPost item={withImage} />);
    const { onError } = MockedImage.mock.calls.at(-1)[0];
    await act(() => onError());
    MockedImage.mockClear();
    await rerender(<AISearchResultPost item={{ ...withImage }} />);
    expect(MockedImage).not.toHaveBeenCalled();
  });
});

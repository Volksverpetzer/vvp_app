import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { act, fireEvent, render } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import React from "react";
import type * as ReactNative from "react-native";
import { AccessibilityInfo } from "react-native";

import Support from "#/components/views/Support";

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn(() => Promise.resolve(true)),
}));
jest.mock("#/components/views/Donate", () => () => null);
let mockShowCampaign = false;
jest.mock("#/components/posts/CampaignBanner", () => {
  const { Text: MockText } =
    jest.requireActual<typeof ReactNative>("react-native");
  return {
    __esModule: true,
    default: () =>
      mockShowCampaign ? <MockText>Kampagnen-Button</MockText> : null,
  };
});
jest.mock("#/components/Icons", () => ({
  CheckboxIcon: () => {
    const { Text } = jest.requireActual<typeof ReactNative>("react-native");
    return <Text testID="copied-icon" />;
  },
  CloseIcon: () => null,
  CopyIcon: () => {
    const { Text } = jest.requireActual<typeof ReactNative>("react-native");
    return <Text testID="copy-icon" />;
  },
  HeartIcon: () => null,
}));
jest.mock("#/constants/Config", () => ({
  __esModule: true,
  default: {
    donations: {
      account: {
        holder: "Volksverpetzer",
        bank: "Testbank",
        IBAN: "DE00 0000 0000 0000 0000 00",
        note: "Spende",
      },
    },
  },
}));

const openBankTransfer = async () => {
  const screen = await render(
    <Support article_link={"https://www.volksverpetzer.de/" as never} />,
  );
  await fireEvent.press(screen.getByText("Dauerauftrag"));
  return screen;
};

describe("Support bank transfer dialog", () => {
  beforeEach(() => jest.clearAllMocks());

  it("opens with the account details", async () => {
    const { getByText } = await openBankTransfer();
    expect(getByText("Banküberweisung")).toBeTruthy();
  });

  it("copies the IBAN when the dialog opens", async () => {
    await openBankTransfer();
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      "DE00 0000 0000 0000 0000 00",
    );
  });

  it.each([
    ["Name", "Volksverpetzer"],
    ["Bank", "Testbank"],
    ["IBAN", "DE00 0000 0000 0000 0000 00"],
    ["Verwendungszweck", "Spende"],
  ])("copies the %s from its copy button", async (label, value) => {
    const { getByLabelText } = await openBankTransfer();
    jest.mocked(Clipboard.setStringAsync).mockClear();
    await fireEvent.press(getByLabelText(`${label} kopieren`));
    expect(Clipboard.setStringAsync).toHaveBeenCalledTimes(1);
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(value);
  });

  describe("copy feedback", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("announces the copy and shows a check mark for two seconds", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      const { getByLabelText, getByTestId, queryAllByTestId } =
        await openBankTransfer();
      const row = getByLabelText("Bank kopieren");

      await fireEvent.press(row);

      expect(announce).toHaveBeenCalledWith("Bank kopiert");
      expect(getByTestId("copied-icon")).toBeTruthy();
      expect(queryAllByTestId("copy-icon")).toHaveLength(3);

      await act(() => jest.advanceTimersByTimeAsync(1999));
      expect(queryAllByTestId("copied-icon")).toHaveLength(1);

      await act(() => jest.advanceTimersByTimeAsync(1));
      expect(queryAllByTestId("copied-icon")).toHaveLength(0);
      expect(queryAllByTestId("copy-icon")).toHaveLength(4);
    });
  });

  it("closes when the backdrop is tapped", async () => {
    const { getByTestId, queryByText } = await openBankTransfer();
    await fireEvent.press(getByTestId("bank-transfer-backdrop"));
    expect(queryByText("Banküberweisung")).toBeNull();
  });

  it("closes on Android's back button", async () => {
    const { getByTestId, queryByText } = await openBankTransfer();
    await fireEvent(getByTestId("bank-transfer"), "requestClose");
    expect(queryByText("Banküberweisung")).toBeNull();
  });

  it("closes from the close button", async () => {
    const { getByLabelText, queryByText } = await openBankTransfer();
    await fireEvent.press(getByLabelText("Schließen"));
    expect(queryByText("Banküberweisung")).toBeNull();
  });
});

describe("Support layout", () => {
  it("starts with the heading when no campaign runs, without an empty slot", async () => {
    const screen = await render(
      <Support article_link={"https://www.volksverpetzer.de/" as never} />,
    );
    const root = screen.toJSON() as { children: { type: string }[] };
    const first = root.children[0] as {
      type: string;
      children?: unknown[];
    };
    expect(first.type).toBe("Text");
    expect(first.children).toContain("So kannst du uns unterstützen:");
  });
  it("puts the campaign button right below the heading", async () => {
    mockShowCampaign = true;
    const screen = await render(
      <Support article_link={"https://www.volksverpetzer.de/" as never} />,
    );
    mockShowCampaign = false;
    const root = screen.toJSON() as { children: { children?: unknown[] }[] };
    expect(root.children[0].children).toContain(
      "So kannst du uns unterstützen:",
    );
    expect(root.children[1].children).toContain("Kampagnen-Button");
  });
});

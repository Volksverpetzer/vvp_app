import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import React from "react";

import Support from "#/components/views/Support";

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn(() => Promise.resolve(true)),
}));
jest.mock("#/components/views/Donate", () => () => null);
jest.mock("#/components/Icons", () => ({
  CheckboxIcon: () => null,
  CloseIcon: () => null,
  CopyIcon: () => null,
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

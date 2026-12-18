import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, View } from "react-native";

import CampaignBanner, { formatEuro } from "#/components/posts/CampaignBanner";
import Colors from "#/constants/Colors";
import type { CampaignEntry, CampaignSummary } from "#/types";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  __esModule: true,
  useRouter: () => ({ push: mockPush }),
}));

const mockOnLinkPress = jest.fn();
jest.mock("#/helpers/Linking", () => ({
  __esModule: true,
  onLinkPress: (...args: unknown[]) => mockOnLinkPress(...args),
}));

const mockRegisterCampaignTap = jest.fn((..._args: unknown[]) =>
  Promise.resolve(),
);
jest.mock("#/helpers/network/Analytics", () => ({
  __esModule: true,
  registerCampaignTap: (...args: unknown[]) => mockRegisterCampaignTap(...args),
}));

let mockCampaign: { campaign?: CampaignEntry; summary?: CampaignSummary } = {};
jest.mock("#/helpers/provider/CampaignProvider", () => ({
  __esModule: true,
  useCampaign: () => ({ ...mockCampaign, refresh: () => {} }),
}));

const campaign: CampaignEntry = {
  id: "xmas2026",
  title: "Hilf uns durch 2027",
  actionLabel: "Jetzt unterstützen",
  route: "https://volksverpetzer.de/weihnachten/",
};

describe("formatEuro", () => {
  it("uses German thousands separators without decimals", () => {
    expect(formatEuro(24208)).toBe("24.208 €");
    expect(formatEuro(1234567.6)).toBe("1.234.568 €");
    expect(formatEuro(5)).toBe("5 €");
  });
});

describe("CampaignBanner", () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockOnLinkPress.mockReset();
    mockRegisterCampaignTap.mockClear();
    mockCampaign = {};
  });

  it("renders nothing without an active campaign", async () => {
    await render(<CampaignBanner placement="feed" />);
    expect(screen.toJSON()).toBeNull();
  });

  it("shows title, progress and amounts", async () => {
    mockCampaign = {
      campaign,
      summary: { goal: 35000, totalRaised: 24208, live: true },
    };
    await render(<CampaignBanner placement="feed" />);
    expect(screen.getByText("Hilf uns durch 2027")).toBeTruthy();
    expect(screen.getByText("24.208 € von 35.000 €")).toBeTruthy();
    expect(screen.getByRole("progressbar").props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 69,
    });
  });

  it("puts the amount prefix in front of the amounts", async () => {
    mockCampaign = {
      campaign: { ...campaign, amountPrefix: "Monatlich:" },
      summary: { goal: 35000, totalRaised: 24208, live: true },
    };
    await render(<CampaignBanner placement="feed" />);
    expect(screen.getByText("Monatlich: 24.208 € von 35.000 €")).toBeTruthy();
  });

  it("draws the progress bar in magenta", async () => {
    mockCampaign = {
      campaign,
      summary: { goal: 35000, totalRaised: 24208, live: true },
    };
    await render(<CampaignBanner placement="feed" />);
    const bar = screen.getByRole("progressbar");
    expect(StyleSheet.flatten(bar.props.style).backgroundColor).toBe(
      Colors.light.surfaceAccent,
    );
    expect(
      StyleSheet.flatten(bar.props.children.props.style).backgroundColor,
    ).toBe(Colors.light.accent);
  });

  it("caps the bar at 100 percent", async () => {
    mockCampaign = {
      campaign,
      summary: { goal: 100, totalRaised: 250, live: true },
    };
    await render(<CampaignBanner placement="feed" />);
    expect(screen.getByRole("progressbar").props.accessibilityValue.now).toBe(
      100,
    );
    expect(screen.getByText("250 € von 100 €")).toBeTruthy();
  });

  it("shows only a campaign button on the support view", async () => {
    mockCampaign = {
      campaign,
      summary: { goal: 35000, totalRaised: 24208, live: true },
    };
    await render(<CampaignBanner placement="support" />);
    const button = screen.getByRole("button", {
      name: "Spende für unsere Kampagne",
    });
    expect(StyleSheet.flatten(button.props.style).backgroundColor).toBe(
      Colors.light.accent,
    );
    // Button, then "oder", as direct siblings so the support view's gap
    // spaces them
    await render(
      <View>
        <CampaignBanner placement="support" />
      </View>,
    );
    const [first, second] = (
      screen.toJSON() as {
        children: {
          props: { accessibilityRole?: string };
          children: unknown[];
        }[];
      }
    ).children;
    expect(first.props.accessibilityRole).toBe("button");
    expect(second.children).toContain("oder");
    expect(screen.queryByText("Hilf uns durch 2027")).toBeNull();
    expect(screen.queryByText("Jetzt unterstützen")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByText("24.208 € von 35.000 €")).toBeNull();
  });

  it("shows the campaign without a bar when progress is unknown", async () => {
    mockCampaign = { campaign };
    await render(<CampaignBanner placement="feed" />);
    expect(screen.getByText("Hilf uns durch 2027")).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("opens an external campaign page and records the tap", async () => {
    mockCampaign = { campaign };
    await render(<CampaignBanner placement="support" />);
    fireEvent.press(screen.getByText("Spende für unsere Kampagne"));
    expect(mockRegisterCampaignTap).toHaveBeenCalledWith(campaign, "support");
    expect(mockOnLinkPress.mock.calls[0][0]).toBe(
      "https://volksverpetzer.de/weihnachten/",
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("draws the button in the accent color (magenta)", async () => {
    mockCampaign = { campaign };
    await render(<CampaignBanner placement="feed" />);
    const button = screen.getByRole("button", { name: "Jetzt unterstützen" });
    expect(StyleSheet.flatten(button.props.style).backgroundColor).toBe(
      Colors.light.accent,
    );
  });

  it("pushes in-app routes", async () => {
    mockCampaign = { campaign: { ...campaign, route: "/support" } };
    await render(<CampaignBanner placement="feed" />);
    fireEvent.press(screen.getByText("Jetzt unterstützen"));
    expect(mockPush).toHaveBeenCalledWith("/support");
    expect(mockOnLinkPress).not.toHaveBeenCalled();
  });
});

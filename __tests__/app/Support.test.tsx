import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { ScrollView } from "react-native-gesture-handler";

import SupportScreen from "#/app/support";
import { spacing } from "#/constants/Spacing";

jest.mock("#/components/bars/NavBar", () => {
  const NavBar = jest.fn(() => null);
  return { __esModule: true, default: NavBar };
});

jest.mock("#/components/views/Support", () => {
  const { Text: MockText } = jest.requireActual("react-native");
  const Support = jest.fn(() => <MockText>Support content</MockText>);
  return { __esModule: true, default: Support };
});

jest.mock("react-native-gesture-handler", () => ({
  ScrollView: jest.fn(({ children }) => children),
}));

describe("SupportScreen", () => {
  it("keeps space between the heart and the campaign banner below it", async () => {
    await render(<SupportScreen />);

    expect(screen.getByText("Support content")).toBeTruthy();
    const [properties] = (ScrollView as unknown as jest.Mock).mock.calls[0];
    const content = StyleSheet.flatten(properties.contentContainerStyle);
    expect(content.gap).toBe(spacing.xl);
  });
});

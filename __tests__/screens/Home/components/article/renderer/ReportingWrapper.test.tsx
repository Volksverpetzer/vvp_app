import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import ReportingWrapper, {
  REPORT_SWIPE_ACTIVATION_OFFSET,
  RIGHTWARD_SWIPE_DISABLED_OFFSET,
} from "#/screens/Home/components/article/renderer/ReportingWrapper";

const mockSwipeableProps = jest.fn();

jest.mock("react-native-gesture-handler/ReanimatedSwipeable", () => {
  const { View } = require("react-native");
  const MockSwipeable = (props: any) => {
    mockSwipeableProps(props);
    return <View>{props.children}</View>;
  };
  return { __esModule: true, default: MockSwipeable };
});

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

describe("ReportingWrapper", () => {
  beforeEach(() => {
    mockSwipeableProps.mockClear();
  });

  it("renders its children", async () => {
    await render(
      <ReportingWrapper url="https://example.org/a" renderIndex={0}>
        <Text>Absatz</Text>
      </ReportingWrapper>,
    );
    expect(screen.getByText("Absatz")).toBeTruthy();
  });

  it("needs a clear leftward swipe so vertical scrolling is not stolen", async () => {
    await render(
      <ReportingWrapper url="https://example.org/a" renderIndex={0}>
        <Text>Absatz</Text>
      </ReportingWrapper>,
    );
    const props = mockSwipeableProps.mock.calls.at(-1)[0];
    // Library default is -10 / 10, which a vertical flick easily exceeds.
    expect(props.dragOffsetFromRight).toBe(-REPORT_SWIPE_ACTIVATION_OFFSET);
    expect(REPORT_SWIPE_ACTIVATION_OFFSET).toBeGreaterThan(10);
    expect(props.dragOffsetFromLeft).toBe(RIGHTWARD_SWIPE_DISABLED_OFFSET);
  });
});

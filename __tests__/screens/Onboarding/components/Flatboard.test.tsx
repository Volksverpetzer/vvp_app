import { act, fireEvent, render } from "@testing-library/react-native";
import React from "react";
import { Platform, Text, useWindowDimensions } from "react-native";

import FlatBoard from "#/screens/Onboarding/components/Flatboard";
import type { OnBoardingData } from "#/screens/Onboarding/components/Flatboard";

const mockScrollTo = jest.fn();
const mockUseWindowDimensions = useWindowDimensions as jest.Mock;

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 400, height: 800, scale: 2, fontScale: 1 })),
}));

// Captured so tests can simulate the carousel reporting a user swipe.
let capturedOnSnapToItem: ((index: number) => void) | null = null;
let capturedCarouselProps: any = null;

jest.mock("react-native-reanimated-carousel", () => {
  const ReactActual = require("react");
  const { View } = require("react-native");

  const Carousel = ReactActual.forwardRef((props: any, ref: any) => {
    capturedOnSnapToItem = props.onSnapToItem;
    capturedCarouselProps = props;
    ReactActual.useImperativeHandle(ref, () => ({
      scrollTo: mockScrollTo,
    }));
    return ReactActual.createElement(
      View,
      { testID: "carousel", style: props.style },
      props.data.map((item: any, index: number) =>
        ReactActual.createElement(
          ReactActual.Fragment,
          { key: item.id },
          props.renderItem({ item, index }),
        ),
      ),
    );
  });

  return { __esModule: true, Carousel };
});

let mockIsVolksverpetzer = false;
jest.mock("#/helpers/utils/variant", () => ({
  get isVolksverpetzer() {
    return mockIsVolksverpetzer;
  },
}));

const makeData = (count: number): OnBoardingData[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    title: `Step ${i + 1}`,
    description: `Description ${i + 1}`,
  }));

const defaultProps = {
  data: makeData(3),
  onFinish: jest.fn(),
};

describe("FlatBoard", () => {
  let originalOS: typeof Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    capturedOnSnapToItem = null;
    capturedCarouselProps = null;
    mockIsVolksverpetzer = false;
    originalOS = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    mockUseWindowDimensions.mockReturnValue({
      width: 400,
      height: 800,
      scale: 2,
      fontScale: 1,
    });
  });

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      value: originalOS,
      configurable: true,
    });
  });

  it("renders the carousel with style-based width/height on native platforms", async () => {
    const { getByTestId } = await render(<FlatBoard {...defaultProps} />);

    const carousel = getByTestId("carousel");
    expect(carousel.props.style).toEqual({ width: 400, height: 800 });
    expect(capturedCarouselProps.loop).toBe(false);
    expect(capturedCarouselProps.data).toEqual(defaultProps.data);
  });

  it("limits the carousel pan to horizontal swipes so slides can scroll", async () => {
    await render(<FlatBoard {...defaultProps} />);

    const gesture = { activeOffsetX: jest.fn() };
    capturedCarouselProps.onConfigurePanGesture(gesture);

    expect(gesture.activeOffsetX).toHaveBeenCalledWith([-10, 10]);
  });

  it("falls back to a plain view without the carousel on web", async () => {
    Object.defineProperty(Platform, "OS", { value: "web", configurable: true });
    const { queryByTestId, getByText } = await render(
      <FlatBoard {...defaultProps} />,
    );

    expect(queryByTestId("carousel")).toBeNull();
    expect(getByText("Step 1")).toBeTruthy();
  });

  it("renders an image-only slide full width without heading or description", async () => {
    const data: OnBoardingData[] = [{ id: 1, icon: 1 }, ...makeData(1)];
    const { toJSON, queryByText } = await render(
      <FlatBoard data={data} onFinish={jest.fn()} />,
    );

    const tree = JSON.stringify(toJSON());
    expect(tree).toContain('"aspectRatio":1');
    expect(tree).toContain('"width":400');
    // Only the second slide contributes text.
    expect(queryByText("Step 1")).toBeTruthy();
    expect(queryByText("Description 1")).toBeTruthy();
    expect(tree.match(/Step \d|Description \d/g)).toHaveLength(2);
  });

  it("renders the logo and headings on the Volksverpetzer variant", async () => {
    mockIsVolksverpetzer = true;
    const data: OnBoardingData[] = [{ id: 1, icon: 1 }, ...makeData(1)];
    const { getByText, toJSON } = await render(
      <FlatBoard data={data} onFinish={jest.fn()} />,
    );

    expect(getByText("Step 1")).toBeTruthy();
    // Heading sits directly under the logo, without the extra top margin.
    expect(JSON.stringify(toJSON())).toContain('"marginTop":0');
  });

  it("returns nothing while the window width is not yet measured", async () => {
    mockUseWindowDimensions.mockReturnValue({
      width: 0,
      height: 800,
      scale: 2,
      fontScale: 1,
    });

    const { toJSON } = await render(<FlatBoard {...defaultProps} />);
    expect(toJSON()).toBeNull();
  });

  it("scrolls the carousel forward and notifies onStepChange when Weiter is pressed", async () => {
    const onStepChange = jest.fn();
    const { getByText } = await render(
      <FlatBoard {...defaultProps} onStepChange={onStepChange} />,
    );

    await act(async () => {
      fireEvent.press(getByText("Weiter"));
      await Promise.resolve();
    });

    expect(mockScrollTo).toHaveBeenCalledWith({ index: 1, animated: true });
    expect(onStepChange).toHaveBeenCalledWith(defaultProps.data[1], 1);
  });

  it("scrolls the carousel backward when Zurück is pressed", async () => {
    const onStepChange = jest.fn();
    const { getByText } = await render(
      <FlatBoard {...defaultProps} onStepChange={onStepChange} />,
    );

    await act(async () => {
      fireEvent.press(getByText("Weiter"));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.press(getByText("Zurück"));
      await Promise.resolve();
    });

    expect(mockScrollTo).toHaveBeenLastCalledWith({
      index: 0,
      animated: true,
    });
    expect(onStepChange).toHaveBeenLastCalledWith(defaultProps.data[0], 0);
  });

  it("clamps forward navigation at the last step", async () => {
    const { getByText } = await render(
      <FlatBoard {...defaultProps} data={makeData(2)} />,
    );

    await act(async () => {
      fireEvent.press(getByText("Weiter"));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.press(getByText("Get Started"));
      await Promise.resolve();
    });

    expect(mockScrollTo).not.toHaveBeenCalledWith({
      index: 2,
      animated: true,
    });
  });

  it("updates the step and calls onStepChange when the carousel reports a snap", async () => {
    const onStepChange = jest.fn();
    await render(<FlatBoard {...defaultProps} onStepChange={onStepChange} />);

    await act(async () => {
      capturedOnSnapToItem!(2);
      await Promise.resolve();
    });

    expect(onStepChange).toHaveBeenCalledWith(defaultProps.data[2], 2);
  });

  it("sizes the carousel to the space left above the stepper", async () => {
    const { getByTestId } = await render(<FlatBoard {...defaultProps} />);

    await act(async () => {
      fireEvent(getByTestId("flatboard-container"), "layout", {
        nativeEvent: { layout: { height: 800, width: 400, x: 0, y: 0 } },
      });
      fireEvent(getByTestId("flatboard-slides"), "layout", {
        nativeEvent: { layout: { height: 700, width: 400, x: 0, y: 0 } },
      });
      await Promise.resolve();
    });

    expect(getByTestId("carousel").props.style).toEqual({
      width: 400,
      height: 700,
    });
  });

  it("renders a step's icon, TopComponent and Component when the container is tall enough", async () => {
    const TopComponent = () => <Text>Top</Text>;
    const Component = () => <Text>Bottom</Text>;
    const data: OnBoardingData[] = [
      {
        id: 1,
        title: "Step 1",
        description: "Description 1",
        icon: 1 as unknown as OnBoardingData["icon"],
        TopComponent,
        Component,
      },
    ];

    const { getByText } = await render(
      <FlatBoard {...defaultProps} data={data} />,
    );

    expect(getByText("Top")).toBeTruthy();
    expect(getByText("Bottom")).toBeTruthy();
  });

  it("keeps a step's Component on short containers and only drops the decorative TopComponent", async () => {
    mockUseWindowDimensions.mockReturnValue({
      width: 360,
      height: 590,
      scale: 2,
      fontScale: 1,
    });
    const TopComponent = () => <Text>Top</Text>;
    const Component = () => <Text>Bottom</Text>;
    const data: OnBoardingData[] = [
      {
        id: 1,
        title: "Step 1",
        description: "Description 1",
        TopComponent,
        Component,
      },
    ];

    const { getByText, queryByText } = await render(
      <FlatBoard {...defaultProps} data={data} />,
    );

    expect(getByText("Bottom")).toBeTruthy();
    expect(queryByText("Top")).toBeNull();
  });

  it("calls onFinish when the finish button on the last step is pressed", async () => {
    const onFinish = jest.fn();
    const { getByText } = await render(
      <FlatBoard {...defaultProps} data={makeData(1)} onFinish={onFinish} />,
    );

    await act(async () => {
      fireEvent.press(getByText("Get Started"));
      await Promise.resolve();
    });

    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});

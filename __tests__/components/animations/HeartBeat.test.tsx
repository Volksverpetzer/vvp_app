import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { act, render } from "@testing-library/react-native";
import { AccessibilityInfo, Animated, Text } from "react-native";

import HeartBeat from "#/components/animations/HeartBeat";

describe("HeartBeat", () => {
  let loopSpy: jest.SpiedFunction<typeof Animated.loop>;
  const start = jest.fn();
  const stop = jest.fn();
  let reduceMotionListener: ((enabled: boolean) => void) | undefined;

  beforeEach(() => {
    start.mockClear();
    stop.mockClear();
    loopSpy = jest
      .spyOn(Animated, "loop")
      .mockReturnValue({ start, stop, reset: jest.fn() } as any);
    jest
      .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
      .mockResolvedValue(false);
    jest
      .spyOn(AccessibilityInfo, "addEventListener")
      .mockImplementation((_event, listener) => {
        reduceMotionListener = listener as (enabled: boolean) => void;
        return { remove: jest.fn() } as any;
      });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    reduceMotionListener = undefined;
  });

  it("renders its children", async () => {
    const { getByText } = await render(
      <HeartBeat active={false}>
        <Text>♥</Text>
      </HeartBeat>,
    );
    expect(getByText("♥")).toBeTruthy();
  });

  it("beats while active", async () => {
    await render(
      <HeartBeat active>
        <Text>♥</Text>
      </HeartBeat>,
    );
    await act(async () => {});
    expect(loopSpy).toHaveBeenCalled();
    expect(start).toHaveBeenCalled();
  });

  it("stays still while inactive", async () => {
    await render(
      <HeartBeat active={false}>
        <Text>♥</Text>
      </HeartBeat>,
    );
    await act(async () => {});
    expect(start).not.toHaveBeenCalled();
  });

  it("stays still with reduce motion and stops when it is turned on", async () => {
    (
      AccessibilityInfo.isReduceMotionEnabled as jest.Mock<
        typeof AccessibilityInfo.isReduceMotionEnabled
      >
    ).mockResolvedValue(true);
    await render(
      <HeartBeat active>
        <Text>♥</Text>
      </HeartBeat>,
    );
    await act(async () => {});
    expect(start).not.toHaveBeenCalled();

    await act(() => {
      reduceMotionListener?.(false);
    });
    expect(start).toHaveBeenCalled();

    await act(() => {
      reduceMotionListener?.(true);
    });
    expect(stop).toHaveBeenCalled();
  });

  it("beats gently and steadily, without long pauses", async () => {
    const timingSpy = jest.spyOn(Animated, "timing");
    const delaySpy = jest.spyOn(Animated, "delay");
    await render(
      <HeartBeat active>
        <Text>♥</Text>
      </HeartBeat>,
    );
    await act(async () => {});

    const steps = timingSpy.mock.calls.map(([, config]) => config);
    const peak = Math.max(...steps.map((config) => Number(config.toValue)));
    const cycle =
      steps.reduce((total, config) => total + (config.duration ?? 0), 0) +
      delaySpy.mock.calls.reduce((total, [ms]) => total + ms, 0);

    expect(peak).toBeLessThanOrEqual(1.1);
    expect(cycle).toBeGreaterThanOrEqual(1200);
    expect(cycle).toBeLessThanOrEqual(1500);
  });
});

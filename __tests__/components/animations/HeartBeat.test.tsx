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
  let sequenceSpy: jest.SpiedFunction<typeof Animated.sequence>;
  const start =
    jest.fn<(callback?: (result: { finished: boolean }) => void) => void>();
  const stop = jest.fn();
  let reduceMotionListener: ((enabled: boolean) => void) | undefined;

  beforeEach(() => {
    start.mockClear();
    stop.mockClear();
    sequenceSpy = jest
      .spyOn(Animated, "sequence")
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
    expect(sequenceSpy).toHaveBeenCalled();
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

  it("beats again after each beat until it is stopped", async () => {
    const { unmount } = await render(
      <HeartBeat active>
        <Text>♥</Text>
      </HeartBeat>,
    );
    await act(async () => {});
    expect(start).toHaveBeenCalledTimes(1);

    start.mock.calls[0][0]?.({ finished: true });
    expect(start).toHaveBeenCalledTimes(2);

    await unmount();
    expect(stop).toHaveBeenCalled();
    start.mock.calls[1][0]?.({ finished: false });
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("beats gently, at a slightly irregular calm pace", async () => {
    sequenceSpy.mockRestore();
    const timingSpy = jest.spyOn(Animated, "timing");
    const delaySpy = jest.spyOn(Animated, "delay");
    const randomSpy = jest.spyOn(Math, "random");

    const beat = async (random: number) => {
      timingSpy.mockClear();
      delaySpy.mockClear();
      randomSpy.mockReturnValue(random);
      const { unmount } = await render(
        <HeartBeat active>
          <Text>♥</Text>
        </HeartBeat>,
      );
      await act(async () => {});
      await unmount();
      const steps = timingSpy.mock.calls.map(([, config]) => config);
      return {
        peak: Math.max(...steps.map((config) => Number(config.toValue))),
        cycle:
          steps.reduce((total, config) => total + (config.duration ?? 0), 0) +
          delaySpy.mock.calls.reduce((total, [ms]) => total + ms, 0),
      };
    };

    const fast = await beat(0);
    const slow = await beat(0.999);
    for (const { peak, cycle } of [fast, slow]) {
      expect(peak).toBeGreaterThan(1);
      expect(peak).toBeLessThanOrEqual(1.1);
      expect(cycle).toBeGreaterThanOrEqual(1100);
      expect(cycle).toBeLessThanOrEqual(1700);
    }
    expect(slow.cycle - fast.cycle).toBeGreaterThanOrEqual(300);
    expect(slow.peak).not.toBe(fast.peak);
  });
});

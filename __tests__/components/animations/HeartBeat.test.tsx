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

import HeartBeat, { createBeat } from "#/components/animations/HeartBeat";

let mockFocused = true;
jest.mock("expo-router/react-navigation", () => ({
  useIsFocused: () => mockFocused,
}));

describe("createBeat", () => {
  it("stays gentle and calm whatever the dice say", () => {
    for (const random of [0, 0.5, 0.999]) {
      const beat = createBeat(() => random);
      expect(Math.max(...beat.outputRange)).toBeGreaterThan(1);
      expect(Math.max(...beat.outputRange)).toBeLessThanOrEqual(1.1);
      expect(beat.durationMs).toBeGreaterThanOrEqual(1100);
      expect(beat.durationMs).toBeLessThanOrEqual(1700);
      expect(beat.inputRange[0]).toBe(0);
      expect(beat.inputRange.at(-1)).toBe(1);
      expect(beat.outputRange[0]).toBe(1);
      expect(beat.outputRange.at(-1)).toBe(1);
    }
  });

  it("differs a little from one roll to the next", () => {
    const fast = createBeat(() => 0);
    const slow = createBeat(() => 0.999);
    expect(slow.durationMs - fast.durationMs).toBeGreaterThanOrEqual(300);
    expect(Math.max(...slow.outputRange)).not.toBe(
      Math.max(...fast.outputRange),
    );
  });
});

describe("HeartBeat", () => {
  let loopSpy: jest.SpiedFunction<typeof Animated.loop>;
  let timingSpy: jest.SpiedFunction<typeof Animated.timing>;
  const start = jest.fn();
  const stop = jest.fn();
  let reduceMotionListener: ((enabled: boolean) => void) | undefined;

  const renderHeart = (active = true) =>
    render(
      <HeartBeat active={active}>
        <Text>♥</Text>
      </HeartBeat>,
    );

  beforeEach(() => {
    mockFocused = true;
    start.mockClear();
    stop.mockClear();
    loopSpy = jest
      .spyOn(Animated, "loop")
      .mockReturnValue({ start, stop, reset: jest.fn() } as any);
    timingSpy = jest.spyOn(Animated, "timing");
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
    const { getByText } = await renderHeart(false);
    expect(getByText("♥")).toBeTruthy();
  });

  it("beats in one native loop while active and visible", async () => {
    await renderHeart();
    await act(async () => {});
    expect(loopSpy).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledTimes(1);
    // A single timing drives the whole beat, so the loop runs natively
    expect(timingSpy).toHaveBeenCalledTimes(1);
    expect(timingSpy.mock.calls[0][1]).toEqual(
      expect.objectContaining({ toValue: 1, useNativeDriver: true }),
    );
  });

  it("stays still while inactive", async () => {
    await renderHeart(false);
    await act(async () => {});
    expect(start).not.toHaveBeenCalled();
  });

  it("pauses while its screen is hidden and rolls a new beat on return", async () => {
    const random = jest.spyOn(Math, "random").mockReturnValue(0);
    const { rerender } = await renderHeart();
    await act(async () => {});
    const firstDuration = timingSpy.mock.calls[0][1].duration;

    mockFocused = false;
    await rerender(
      <HeartBeat active>
        <Text>♥</Text>
      </HeartBeat>,
    );
    expect(stop).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledTimes(1);

    random.mockReturnValue(0.999);
    mockFocused = true;
    await rerender(
      <HeartBeat active>
        <Text>♥</Text>
      </HeartBeat>,
    );
    expect(start).toHaveBeenCalledTimes(2);
    expect(timingSpy.mock.calls[1][1].duration).not.toBe(firstDuration);
  });

  it("stops when unmounted", async () => {
    const { unmount } = await renderHeart();
    await act(async () => {});
    await unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("stays still with reduce motion and stops when it is turned on", async () => {
    (
      AccessibilityInfo.isReduceMotionEnabled as jest.Mock<
        typeof AccessibilityInfo.isReduceMotionEnabled
      >
    ).mockResolvedValue(true);
    await renderHeart();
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
});

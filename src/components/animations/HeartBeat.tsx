import { useIsFocused } from "expo-router/react-navigation";
import type { PropsWithChildren } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";

// A calm resting heartbeat, about 45 per minute: "ba-dum" (a beat, then a
// softer one) and a short rest. Small enough to keep running next to what
// someone reads. Strength and rest are rolled anew each time the screen comes
// into view, so the heart doesn't feel mechanical.
const BEAT_SCALE = { min: 1.07, max: 1.1 };
const ECHO_SCALE = { min: 1.03, max: 1.05 };
const BEAT_MS = 120;
const PAUSE_MS = { min: 560, max: 1000 };

interface Beat {
  durationMs: number;
  inputRange: number[];
  outputRange: number[];
}

/**
 * One heartbeat cycle as a scale curve over progress 0..1: up to the beat,
 * back, up to the softer echo, back (twice as slow), then rest.
 */
export const createBeat = (random: () => number = Math.random): Beat => {
  const between = ({ min, max }: { min: number; max: number }) =>
    min + random() * (max - min);
  const peak = between(BEAT_SCALE);
  const echo = between(ECHO_SCALE);
  const durationMs = BEAT_MS * 5 + between(PAUSE_MS);
  const at = (ms: number) => ms / durationMs;
  return {
    durationMs,
    inputRange: [
      0,
      at(BEAT_MS),
      at(BEAT_MS * 2),
      at(BEAT_MS * 3),
      at(BEAT_MS * 5),
      1,
    ],
    outputRange: [1, peak, 1, echo, 1, 1],
  };
};

interface HeartBeatProperties extends PropsWithChildren {
  /** Beat only while true. */
  active: boolean;
}

/**
 * Lets its child (the header heart) beat like a heart while `active` and its
 * screen is in view. One looping timing drives the whole cycle, so it runs on
 * the native side without waking the JS thread on every beat. Stays still
 * when the system's "Reduce motion" setting is on.
 */
const HeartBeat = ({ active, children }: HeartBeatProperties) => {
  const progress = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(true);
  const focused = useIsFocused();
  const running = active && focused && !reduceMotion;

  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (!cancelled) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  // A new roll each time the heart starts (e.g. when its screen comes back)
  const beat = useMemo(() => (running ? createBeat() : undefined), [running]);

  useEffect(() => {
    if (!beat) return;
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: beat.durationMs,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => {
      animation.stop();
      progress.setValue(0);
    };
  }, [beat, progress]);

  const scale = beat
    ? progress.interpolate({
        inputRange: beat.inputRange,
        outputRange: beat.outputRange,
      })
    : 1;

  return (
    <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
  );
};

export default HeartBeat;

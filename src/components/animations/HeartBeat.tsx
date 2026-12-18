import type { PropsWithChildren } from "react";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";

// A calm resting heartbeat, about 45 per minute: "ba-dum" (a beat, then a
// softer one) and a short rest. Small enough to keep running next to what
// someone reads. Each beat varies a little in strength and in the rest that
// follows, so it feels alive rather than mechanical.
const BEAT_SCALE = { min: 1.07, max: 1.1 };
const ECHO_SCALE = { min: 1.03, max: 1.05 };
const BEAT_MS = 120;
const PAUSE_MS = { min: 560, max: 1000 };

const between = ({ min, max }: { min: number; max: number }) =>
  min + Math.random() * (max - min);

interface HeartBeatProperties extends PropsWithChildren {
  /** Beat only while true. */
  active: boolean;
}

/**
 * Lets its child (the header heart) beat like a heart while `active`. Stays
 * still when the system's "Reduce motion" setting is on.
 */
const HeartBeat = ({ active, children }: HeartBeatProperties) => {
  const scale = useRef(new Animated.Value(1)).current;
  const [reduceMotion, setReduceMotion] = useState(true);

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

  useEffect(() => {
    if (!active || reduceMotion) return;
    const to = (value: number, duration = BEAT_MS) =>
      Animated.timing(scale, {
        toValue: value,
        duration,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
    let stopped = false;
    let current: Animated.CompositeAnimation | undefined;
    const beat = () => {
      if (stopped) return;
      current = Animated.sequence([
        to(between(BEAT_SCALE)),
        to(1),
        to(between(ECHO_SCALE)),
        to(1, BEAT_MS * 2),
        Animated.delay(between(PAUSE_MS)),
      ]);
      current.start(({ finished }) => {
        if (finished) beat();
      });
    };
    beat();
    return () => {
      stopped = true;
      current?.stop();
      scale.setValue(1);
    };
  }, [active, reduceMotion, scale]);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
  );
};

export default HeartBeat;

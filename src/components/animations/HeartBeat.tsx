import type { PropsWithChildren } from "react";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";

// One "ba-dum" (a strong beat, then a softer one), then a pause, so the heart
// catches the eye without pulsing nonstop next to what someone reads.
const BEAT_SCALE = 1.25;
const ECHO_SCALE = 1.15;
const BEAT_MS = 110;
const PAUSE_MS = 2600;

interface HeartBeatProperties extends PropsWithChildren {
  /** Beat only while true (e.g. while a donation campaign runs). */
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
    const animation = Animated.loop(
      Animated.sequence([
        to(BEAT_SCALE),
        to(1),
        to(ECHO_SCALE),
        to(1, BEAT_MS * 2),
        Animated.delay(PAUSE_MS),
      ]),
    );
    animation.start();
    return () => {
      animation.stop();
      scale.setValue(1);
    };
  }, [active, reduceMotion, scale]);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>
  );
};

export default HeartBeat;

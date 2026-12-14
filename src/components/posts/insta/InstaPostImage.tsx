import type { ImageLoadEventData } from "expo-image";
import { Image } from "expo-image";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Platform, View } from "react-native";
import type { ViewInstance } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import { SnapbackZoom } from "react-native-zoom-toolkit";

import { globalStyles } from "#/constants/GlobalStyles";
import { spacing } from "#/constants/Spacing";

// Exported for direct unit testing — the wheel listener it's used from is a
// native, non-passive DOM listener attached imperatively via a ref (see
// below), which the test renderer can't simulate, so this keeps the actual
// decision logic covered independently of that wiring.
export const isHorizontallyDominant = (deltaX: number, deltaY: number) =>
  Math.abs(deltaX) > Math.abs(deltaY);

interface InstaPostImageProps {
  photos: string[];
  width: number;
  corporate: string;
  inView?: boolean;
  id: string;
  onPress?: () => void;
  onLongPress: (source: string) => void;
  onFirstLoad?: () => void;
  onPageChange?: () => void;
}

const Dot = ({
  index,
  progress,
  color,
}: {
  index: number;
  progress: SharedValue<number>;
  color: string;
}) => {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.value,
      [index - 1, index, index + 1],
      [0.3, 1, 0.3],
      Extrapolation.CLAMP,
    ),
  }));
  return (
    <Animated.View
      style={[
        {
          height: 5,
          width: 5,
          backgroundColor: color,
          borderRadius: 5,
        },
        style,
      ]}
    />
  );
};

const InstaPostImage = ({
  photos,
  width,
  corporate,
  inView,
  id,
  onPress,
  onLongPress,
  onFirstLoad,
  onPageChange,
}: InstaPostImageProps) => {
  const [ratio, setRatio] = useState(1.33333);
  const [page, setPage] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const progressValue = useSharedValue(0);

  const handleLoad = useCallback(
    (event: ImageLoadEventData) => {
      if (loaded) return;
      const { width: w, height: h } = event.source;
      const nextRatio = Math.round((h / w) * 100) / 100;
      // Malformed image metadata (e.g. width 0) would otherwise produce an
      // Infinity/NaN aspectRatio and break layout — keep the existing
      // fallback ratio instead.
      if (Number.isFinite(nextRatio) && nextRatio > 0) {
        setRatio(nextRatio);
      }
      setLoaded(true);
      onFirstLoad?.();
    },
    [loaded, onFirstLoad],
  );

  // Drives dot opacity on the UI thread during scroll
  const scrollHandler = useAnimatedScrollHandler(
    {
      onScroll: (event) => {
        progressValue.value = event.contentOffset.x / Math.max(width, 1);
      },
    },
    [width],
  );

  const handleMomentumScrollEnd = useCallback(
    (event: { nativeEvent: { contentOffset: { x: number } } }) => {
      const newPage = Math.round(
        event.nativeEvent.contentOffset.x / Math.max(width, 1),
      );
      if (page !== newPage) {
        onPageChange?.();
        setPage(newPage);
      }
    },
    [page, width, onPageChange],
  );

  const imageStyle = useMemo(
    () => ({ width, aspectRatio: 1 / ratio }),
    [width, ratio],
  );

  // On web, a trackpad's diagonal swipe carries both deltaX and deltaY —
  // without this, the vertical component bleeds into the page's scroll at
  // the same time the horizontal one moves the slider, making the image
  // wobble vertically while swiping through it. Only suppress the page
  // scroll when the gesture is horizontally dominant, so a normal
  // (vertical) scroll over the carousel still scrolls the feed.
  //
  // This has to be a native, non-passive DOM listener rather than a JSX
  // onWheel prop: React registers wheel listeners as passive by default
  // (matching the browser's own scroll-performance intervention), and
  // preventDefault() is silently ignored inside a passive listener.
  const wrapperRef = React.useRef<ViewInstance>(null);
  const multiPhoto = photos.length > 1;

  useEffect(() => {
    if (Platform.OS !== "web" || !multiPhoto) return;
    const node = wrapperRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== "function") return;

    const onWheel = (event: WheelEvent) => {
      if (isHorizontallyDominant(event.deltaX, event.deltaY)) {
        event.preventDefault();
      }
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [multiPhoto]);

  return (
    <View>
      <View style={{ backgroundColor: corporate }} ref={wrapperRef}>
        <Animated.ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          bounces={false}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          onMomentumScrollEnd={handleMomentumScrollEnd}
        >
          {photos.map((source, index) => (
            // Tap and long press go through SnapbackZoom's own gestures
            // instead of a Pressable around it: a JS Pressable and the
            // native gesture-handler taps inside would race for the same
            // touch. The View keeps the button semantics for screen readers.
            <View
              key={index * 163 + id}
              accessible
              accessibilityRole="button"
              accessibilityHint="Gedrückt halten zum Teilen"
              accessibilityActions={[
                { name: "activate" },
                { name: "longpress" },
              ]}
              onAccessibilityAction={({ nativeEvent }) => {
                if (nativeEvent.actionName === "activate") onPress?.();
                if (nativeEvent.actionName === "longpress") onLongPress(source);
              }}
            >
              {/* Snaps back to its original size once the pinch ends, like
                  Instagram's feed. Unlike the previous zoom library it never
                  turns trackpad swipes into a pan (web, iPad, Mac), so the
                  image no longer moves when swiping over it. */}
              <SnapbackZoom
                maxScale={3}
                onTap={onPress}
                onLongPress={() => onLongPress(source)}
              >
                <Image
                  onLoad={handleLoad}
                  contentFit="cover"
                  source={
                    page >= index - 1 && inView
                      ? {
                          uri: source,
                          // Not CORS-safelisted: sending it on web would force
                          // a preflight the media proxy doesn't answer.
                          ...(Platform.OS !== "web" && {
                            headers: { "Cache-Control": "max-age=604000" },
                          }),
                        }
                      : undefined
                  }
                  style={imageStyle}
                />
              </SnapbackZoom>
            </View>
          ))}
        </Animated.ScrollView>
      </View>

      {multiPhoto && (
        <View
          style={[
            globalStyles.centered,
            { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
          ]}
        >
          {photos.map((_, index) => (
            <Dot
              key={index}
              index={index}
              progress={progressValue}
              color={corporate}
            />
          ))}
        </View>
      )}
    </View>
  );
};

export default React.memo(InstaPostImage);

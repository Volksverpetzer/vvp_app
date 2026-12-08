import { Image } from "expo-image";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useState } from "react";
import { View, useWindowDimensions } from "react-native";

import { PlayIcon } from "#/components/Icons";
import UiBadge from "#/components/ui/UiBadge";
import UiPressable from "#/components/ui/UiPressable";
import UiText from "#/components/ui/UiText";
import { globalStyles } from "#/constants/GlobalStyles";
import { useCorporateColor } from "#/hooks/useAppColorScheme";
import { useFeedDimensions } from "#/hooks/useFeedDimensions";

const INSTAGRAM_BRAND_COLOR = "#E1306C";
const BLACK = "#000";
/** Reels are portrait, 9:16. */
const REEL_ASPECT = 16 / 9;
/** Share of the window height a Reel may take, so it doesn't fill the feed. */
const MAX_HEIGHT_SHARE = 0.7;

type ReelVideoProps = {
  videoUrl: string;
  thumbnailUrl?: string;
  title: string;
  /** false once the card scrolled out of view: the player pauses. */
  inView?: boolean;
  onPlay?: () => void;
  maxHeight?: number;
};

/**
 * The player itself. Only mounted after the tap, so no video is requested
 * (and no Bunny traffic spent) for Reels nobody starts.
 */
const ReelPlayer = ({
  videoUrl,
  inView,
}: Pick<ReelVideoProps, "videoUrl" | "inView">) => {
  const player = useVideoPlayer(videoUrl, (p) => {
    p.play();
  });

  useEffect(() => {
    if (inView === false) player.pause();
  }, [inView, player]);

  return (
    <VideoView
      player={player}
      style={{ width: "100%", height: "100%" }}
      contentFit="contain"
      nativeControls
      fullscreenOptions={{ enable: true }}
      accessibilityLabel="Instagram Video"
      accessibilityHint="Videoplayer mit Wiedergabesteuerung"
    />
  );
};

/**
 * An Instagram Reel: cover image with a play button, replaced by a native
 * player once tapped.
 */
const ReelVideo = ({
  videoUrl,
  thumbnailUrl,
  title,
  inView,
  onPlay,
  maxHeight,
}: ReelVideoProps) => {
  const [started, setStarted] = useState(false);
  const corporate = useCorporateColor();
  const { width } = useFeedDimensions();
  const { height: windowHeight } = useWindowDimensions();
  const height = Math.min(
    width * REEL_ASPECT,
    maxHeight ?? windowHeight * MAX_HEIGHT_SHARE,
  );

  if (started)
    return (
      <View style={{ width: "100%", height, backgroundColor: BLACK }}>
        <ReelPlayer videoUrl={videoUrl} inView={inView} />
      </View>
    );

  return (
    <UiPressable
      accessibilityRole="button"
      accessibilityLabel={`Instagram Video abspielen: ${title}`}
      accessibilityHint="Startet die Wiedergabe des Videos"
      onPress={() => {
        setStarted(true);
        onPlay?.();
      }}
      style={{ width: "100%", height, backgroundColor: corporate }}
    >
      {thumbnailUrl ? (
        <Image
          testID="reel-cover"
          style={{ flex: 1, width: "100%" }}
          source={{ uri: thumbnailUrl }}
          contentFit="cover"
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <View style={[globalStyles.centeredAbsolute, { pointerEvents: "none" }]}>
        <PlayIcon size={56} color={INSTAGRAM_BRAND_COLOR} />
      </View>
      <UiBadge position="topLeft" color="primary">
        <UiText style={[globalStyles.pillLabel, globalStyles.whiteText]}>
          Video
        </UiText>
      </UiBadge>
    </UiPressable>
  );
};

export default ReelVideo;

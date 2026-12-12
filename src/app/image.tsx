import { Image } from "expo-image";
import type { ImageLoadEventData } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import { ResumableZoom, fitContainer } from "react-native-zoom-toolkit";

import { ErrorIcon } from "#/components/Icons";
import NavBar from "#/components/bars/NavBar";
import UiEmptyState from "#/components/ui/UiEmptyState";
import Colors from "#/constants/Colors";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";

const ImageScreen = () => {
  const { uri } = useLocalSearchParams<{ uri?: string | string[] }>();
  const imageUri = typeof uri === "string" ? uri : undefined;
  const colorScheme = useAppColorScheme();
  const backgroundColor = Colors[colorScheme].background;
  const [container, setContainer] = useState({ width: 0, height: 0 });
  const [aspectRatio, setAspectRatio] = useState<number>();

  const onLayout = ({ nativeEvent }: LayoutChangeEvent) =>
    setContainer({
      width: nativeEvent.layout.width,
      height: nativeEvent.layout.height,
    });

  const onLoad = ({ source }: ImageLoadEventData) => {
    const ratio = source.width / source.height;
    if (Number.isFinite(ratio) && ratio > 0) setAspectRatio(ratio);
  };

  // ResumableZoom measures its child to know how far a zoomed image can be
  // panned, so the image needs an explicit size: fitted to the screen once
  // its proportions are known, the whole screen until then.
  const imageSize = aspectRatio
    ? fitContainer(aspectRatio, container)
    : container;

  return (
    <View style={{ flex: 1, backgroundColor }}>
      {imageUri ? (
        <View style={{ flex: 1 }} onLayout={onLayout} testID="image-zoom-area">
          {container.width > 0 && (
            <ResumableZoom maxScale={5}>
              <Image
                source={{ uri: imageUri }}
                style={imageSize}
                contentFit="contain"
                onLoad={onLoad}
              />
            </ResumableZoom>
          )}
        </View>
      ) : (
        <View style={{ flex: 1, justifyContent: "center" }}>
          <UiEmptyState icon={<ErrorIcon />}>
            Bild konnte nicht geladen werden
          </UiEmptyState>
        </View>
      )}
      <NavBar />
    </View>
  );
};

export default ImageScreen;

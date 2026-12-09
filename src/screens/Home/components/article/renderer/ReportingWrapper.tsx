import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";

import { ReportIcon } from "#/components/Icons";
import RightAction from "#/components/actions/RightAction";
import Colors from "#/constants/Colors";
import { iconSizes } from "#/constants/IconSizes";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import type { HttpsUrl } from "#/types";

/**
 * Leftward travel (px) before the report swipe takes the touch. The library
 * default of 10 px is less than a finger drifts sideways during a normal
 * vertical flick, so the swipe kept stealing the article's scroll.
 */
export const REPORT_SWIPE_ACTIVATION_OFFSET = 40;

/**
 * There are no left actions, so a rightward swipe has nothing to open. A
 * threshold no finger reaches keeps rightward drift from activating the swipe
 * (and blocking the scroll) at all.
 */
export const RIGHTWARD_SWIPE_DISABLED_OFFSET = 10_000;

interface ReportingWrapperProperties {
  url: HttpsUrl;
  renderIndex: number;
  /** Added to renderIndex when reporting; read at report time. */
  indexOffset?: () => number;
  children: ReactNode;
}

/**
 * Handles Swipeable / RightActions / Navigation für error reporting.
 */
const ReportingWrapper = ({
  url,
  renderIndex,
  indexOffset,
  children,
}: ReportingWrapperProperties) => {
  const router = useRouter();
  const colorScheme = useAppColorScheme();

  const errorReport = () => {
    router.push({
      pathname: "/(tabs)/contact",
      params: {
        category: "app_feedback",
        url,
        index: String(renderIndex + (indexOffset?.() ?? 0)),
      },
    });
  };

  return (
    <Swipeable
      dragOffsetFromRight={-REPORT_SWIPE_ACTIVATION_OFFSET}
      dragOffsetFromLeft={RIGHTWARD_SWIPE_DISABLED_OFFSET}
      renderRightActions={(p, d, s) => (
        <RightAction
          progress={p}
          drag={d}
          swipeable={s}
          icon={<ReportIcon color="white" size={iconSizes.md} />}
          label="Fehler melden"
          backgroundColor={Colors[colorScheme].surfaceError}
          onAction={errorReport}
        />
      )}
    >
      {children}
    </Swipeable>
  );
};

export default ReportingWrapper;

import { useMemo } from "react";
import type { ColorValue, GestureResponderEvent } from "react-native";
import { StyleSheet, View, useWindowDimensions } from "react-native";

import UiPressable from "#/components/ui/UiPressable";
import UiText from "#/components/ui/UiText";
import { radii } from "#/constants/BorderRadius";
import { globalStyles } from "#/constants/GlobalStyles";
import { spacing } from "#/constants/Spacing";
import { useCorporateColor } from "#/hooks/useAppColorScheme";

import type { OnBoardingData } from "./Flatboard";

interface StandardStepperProperties {
  step: number;
  data: OnBoardingData[];
  onFinish: (event: GestureResponderEvent) => void;
  previousStep: (event: GestureResponderEvent) => void;
  nextStep: (event: GestureResponderEvent) => void;
  accentColor?: ColorValue;
  buttonTitle?: string;
  hideIndicator?: boolean;
}

const StandardStepper = (properties: StandardStepperProperties) => {
  const {
    step,
    data,
    onFinish,
    previousStep,
    nextStep,
    accentColor,
    buttonTitle,
  } = properties;
  const corporate = useCorporateColor();
  const { fontScale } = useWindowDimensions();
  // At large system font sizes "Zurück", the dots and "Weiter" no longer fit
  // in one row: the dots move to their own row and the finish button may wrap
  const stacked = fontScale > STACKED_FONT_SCALE;
  return useMemo(() => {
    const backButton =
      step === 0 ? (
        <View style={!stacked && { width: 89 }} />
      ) : (
        <UiPressable accessibilityRole="button" onPress={previousStep}>
          <UiText style={stepperStyles.nextButton}>Zurück</UiText>
        </UiPressable>
      );
    const dots = [...Array.from({ length: data.length }).keys()].map(
      (_, index) => {
        const opacity = step === index ? 1 : 0.3;
        return (
          <View
            key={String(index)} // we will use i for the key because no two (or more) elements in an array will have the same index
            style={{
              opacity,
              height: 5,
              width: 5,
              backgroundColor: accentColor,
              marginHorizontal: spacing.xs,
              marginVertical: spacing.md,
              borderRadius: 5,
            }}
          />
        );
      },
    );
    const forwardButton =
      step < data.length - 1 ? (
        <UiPressable accessibilityRole="button" onPress={nextStep}>
          <UiText style={stepperStyles.nextButton}>Weiter</UiText>
        </UiPressable>
      ) : (
        <UiPressable
          accessibilityRole="button"
          onPress={onFinish}
          style={[
            stepperStyles.skipButton,
            stacked && stepperStyles.flexFinishButton,
            { backgroundColor: accentColor ?? corporate },
          ]}
        >
          <UiText style={[globalStyles.whiteText, { textAlign: "center" }]}>
            {buttonTitle || "Get Started"}
          </UiText>
        </UiPressable>
      );

    if (stacked) {
      return (
        <View style={[stepperStyles.container, stepperStyles.stackedContainer]}>
          <View style={stepperStyles.dots} testID="stepper-dots">
            {dots}
          </View>
          <View style={[stepperStyles.stepper, { gap: spacing.md }]}>
            {backButton}
            {forwardButton}
          </View>
        </View>
      );
    }
    return (
      <View style={[stepperStyles.container, stepperStyles.stepper]}>
        {backButton}
        {dots}
        {forwardButton}
      </View>
    );
  }, [
    accentColor,
    buttonTitle,
    corporate,
    data.length,
    nextStep,
    onFinish,
    previousStep,
    stacked,
    step,
  ]);
};

/** iOS "XXXL", the largest non-accessibility size, is about 1.35 */
const STACKED_FONT_SCALE = 1.3;

const stepperStyles = StyleSheet.create({
  nextButton: {
    borderRadius: 24,
    minWidth: 90,
    padding: spacing.md,
    textAlign: "center",
  },
  skipButton: {
    alignItems: "center",
    borderRadius: radii.xs,
    justifyContent: "center",
    minWidth: 90,
    padding: spacing.md,
  },
  container: {
    marginBottom: 30,
    paddingHorizontal: spacing.huge,
    width: "100%",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
  },
  flexFinishButton: {
    // Only the finish button gives way: its title can wrap between words,
    // while the one-word "Zurück" and "Weiter" would break mid-word
    flexShrink: 1,
  },
  stackedContainer: {
    // The words need the width more than the outer margin does
    paddingHorizontal: spacing.lg,
  },
  stepper: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
});

export default StandardStepper;

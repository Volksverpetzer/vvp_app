import * as Clipboard from "expo-clipboard";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";

import { CheckboxIcon, CopyIcon, HeartIcon } from "#/components/Icons";
import CampaignBanner from "#/components/posts/CampaignBanner";
import Typography from "#/components/ui/Typography";
import UiModal from "#/components/ui/UiModal";
import UiPressable from "#/components/ui/UiPressable";
import UiSpace from "#/components/ui/UiSpace";
import UiText from "#/components/ui/UiText";
import Colors from "#/constants/Colors";
import Config from "#/constants/Config";
import { MIN_TOUCH_TARGET, iconSizes } from "#/constants/IconSizes";
import { spacing } from "#/constants/Spacing";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import type { HttpsUrl } from "#/types";

import Donate from "./Donate";

interface SupportProperties {
  article_link: HttpsUrl;
}

interface CopyRowProperties {
  label: string;
  value: string;
  color: string;
}

const COPIED_FEEDBACK_MS = 2000;

/**
 * One line of the bank details with a button that copies just its value.
 * The icon turns into a check mark for a moment, since iOS (and Android
 * before 13) show no feedback of their own when the clipboard changes.
 */
const CopyRow = ({ label, value, color }: CopyRowProperties) => {
  const [copied, setCopied] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timeout.current) clearTimeout(timeout.current);
    },
    [],
  );

  const copy = async () => {
    await Clipboard.setStringAsync(value);
    setCopied(true);
    AccessibilityInfo.announceForAccessibility(`${label} kopiert`);
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
  };

  const Icon = copied ? CheckboxIcon : CopyIcon;

  return (
    <View style={styles.row}>
      <UiText selectable size="base" style={styles.rowText}>
        {label}: {value}
      </UiText>
      <UiPressable
        accessibilityRole="button"
        accessibilityLabel={`${label} kopieren`}
        accessibilityHint="Kopiert den Wert in die Zwischenablage"
        onPress={copy}
        style={styles.copyButton}
        testID={`copy-${label}`}
      >
        <Icon color={color} size={iconSizes.sm} />
      </UiPressable>
    </View>
  );
};

const Support = ({ article_link }: SupportProperties) => {
  const [showBank, setShowBank] = useState(false);
  const colorScheme = useAppColorScheme();
  const backgroundColor = Colors[colorScheme].surface;
  const corporate = Colors[colorScheme].primary;

  const banktransfer = async () => {
    setShowBank(true);
    await Clipboard.setStringAsync(Config.donations.account.IBAN);
  };

  return (
    <View
      style={{
        backgroundColor: "transparent",
        gap: spacing.xl,
        alignItems: "center",
        overflow: "hidden",
      }}
    >
      {/* Renders nothing without a campaign, so the gap above stays as before */}
      <CampaignBanner placement="support" />
      <UiText
        size="xxxl"
        style={{
          color: Colors[colorScheme].text,
          textAlign: "center",
        }}
      >
        So kannst du uns unterstützen:
      </UiText>
      <Donate
        paypalAlways={true}
        background={backgroundColor}
        article_link={article_link}
      />
      <UiText size="base" style={{ textAlign: "center" }}>
        Du willst die Extrameile gehen?{"\n"}
        Damit jeder Cent bei uns ankommt,{"\n"}kannst du einen
      </UiText>
      <UiPressable
        accessibilityRole="button"
        onPress={banktransfer}
        style={{ padding: spacing.md }}
      >
        <Typography type="heading" style={{ color: corporate }}>
          Dauerauftrag
        </Typography>
      </UiPressable>
      <UiText size="base" style={{ textAlign: "center" }}>
        direkt bei der Bank einrichten.
      </UiText>
      <UiModal
        isVisible={showBank}
        onClose={() => setShowBank(false)}
        title="Banküberweisung"
        testID="bank-transfer"
      >
        <View style={styles.body}>
          <UiSpace size={spacing.lg} />
          <UiText size="base" style={styles.centered}>
            Wow, du bist der Hammer! Danke für deine Mühe, wir wissen das echt
            zu schätzen!
          </UiText>
          <UiSpace size={spacing.xl} />
          <UiText size="base" style={styles.centered}>
            Die IBAN ist schon in deiner Zwischenablage. Alle Angaben kannst du
            hier auch einzeln kopieren:
          </UiText>
          <UiSpace size={spacing.lg} />
          <View style={styles.details}>
            <CopyRow
              label="Name"
              value={Config.donations.account.holder}
              color={corporate}
            />
            <CopyRow
              label="Bank"
              value={Config.donations.account.bank}
              color={corporate}
            />
            <CopyRow
              label="IBAN"
              value={Config.donations.account.IBAN}
              color={corporate}
            />
            <CopyRow
              label="Verwendungszweck"
              value={Config.donations.account.note}
              color={corporate}
            />
          </View>
          <UiSpace size={spacing.lg} />
          <HeartIcon color={corporate} size={iconSizes.lg} />
        </View>
      </UiModal>
    </View>
  );
};

const styles = StyleSheet.create({
  body: {
    alignItems: "center",
    backgroundColor: "transparent",
  },
  centered: {
    textAlign: "center",
  },
  details: {
    alignSelf: "stretch",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  rowText: {
    flexShrink: 1,
  },
  copyButton: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default Support;

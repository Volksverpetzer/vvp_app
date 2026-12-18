import { useRouter } from "expo-router";
import { View } from "react-native";

import UiButton from "#/components/ui/UiButton";
import UiCard from "#/components/ui/UiCard";
import UiText from "#/components/ui/UiText";
import { radii } from "#/constants/BorderRadius";
import Colors from "#/constants/Colors";
import { spacing } from "#/constants/Spacing";
import { onLinkPress } from "#/helpers/Linking";
import { registerCampaignTap } from "#/helpers/network/Analytics";
import { useCampaign } from "#/helpers/provider/CampaignProvider";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import type { CampaignEntry, CampaignSummary, HttpsUrl } from "#/types";

const BAR_HEIGHT = 10;

/**
 * Whole euros with German thousands separators ("24.208 €"). Built by hand
 * rather than with Intl, which Hermes doesn't localize the same way on every
 * platform.
 */
export const formatEuro = (amount: number): string =>
  `${String(Math.round(amount)).replaceAll(/\B(?=(\d{3})+(?!\d))/g, ".")} €`;

interface CampaignBannerProperties {
  /** Where the banner is shown, sent with the "Campaign Tap" event. */
  placement: "feed" | "support";
}

/**
 * The running donation campaign (see CampaignProvider): title, progress bar
 * and a button to the campaign page. Not dismissible: it disappears when the
 * campaign ends. Renders nothing while no campaign is active.
 */
const CampaignBanner = ({ placement }: CampaignBannerProperties) => {
  const { campaign, summary } = useCampaign();
  if (!campaign) return null;
  // The support view already asks for money right below, so it shows only
  // title and button there; the progress stays on the home feed.
  return (
    <CampaignCard
      campaign={campaign}
      summary={placement === "support" ? undefined : summary}
      placement={placement}
    />
  );
};

const CampaignCard = ({
  campaign,
  summary,
  placement,
}: CampaignBannerProperties & {
  campaign: CampaignEntry;
  summary?: CampaignSummary;
}) => {
  const router = useRouter();
  const colorScheme = useAppColorScheme();
  const colors = Colors[colorScheme];

  const percent = summary
    ? Math.min(100, Math.round((summary.totalRaised / summary.goal) * 100))
    : undefined;

  const handlePress = () => {
    void registerCampaignTap(campaign, placement);
    const { route } = campaign;
    if (typeof route === "string" && route.startsWith("https://")) {
      onLinkPress(route as HttpsUrl, router);
    } else {
      router.push(route);
    }
  };

  return (
    // Full width also inside centered layouts like the support view
    <UiCard style={{ gap: spacing.md, alignSelf: "stretch" }}>
      <UiText size="lg" bold>
        {campaign.title}
      </UiText>
      {summary && (
        <View style={{ gap: spacing.sm }}>
          {/* eslint-disable-next-line @volksverpetzer/react-native-a11y/has-accessibility-hint -- non-interactive progress bar: the label and value describe it, there is no action for a hint to explain. */}
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Spendenstand"
            accessibilityValue={{ min: 0, max: 100, now: percent }}
            style={{
              height: BAR_HEIGHT,
              borderRadius: radii.full,
              backgroundColor: colors.surfaceAccent,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${percent}%`,
                height: "100%",
                borderRadius: radii.full,
                backgroundColor: colors.accent,
              }}
            />
          </View>
          <UiText size="sm" style={{ color: colors.textMuted }}>
            {[
              campaign.amountPrefix,
              `${formatEuro(summary.totalRaised)} von ${formatEuro(summary.goal)}`,
            ]
              .filter(Boolean)
              .join(" ")}
          </UiText>
        </View>
      )}
      {/* Magenta like the campaign pages, to set it apart from the blue UI */}
      <UiButton
        label={campaign.actionLabel}
        color="accent"
        onPress={handlePress}
      />
    </UiCard>
  );
};

export default CampaignBanner;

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

/** Label of the plain button that stands in for the banner on the support view. */
const SUPPORT_BUTTON_LABEL = "Spende für unsere Kampagne";

/**
 * The running donation campaign (see CampaignProvider). On the home feed: a
 * card with title, progress bar and a button to the campaign page. On the
 * support view, which lists the ways to donate right below, just a button to
 * the campaign page. Not dismissible: it disappears when the campaign ends.
 * Renders nothing while no campaign is active.
 */
const CampaignBanner = ({ placement }: CampaignBannerProperties) => {
  const { campaign, summary } = useCampaign();
  if (!campaign) return null;
  if (placement === "support") return <CampaignButton campaign={campaign} />;
  return (
    <CampaignCard campaign={campaign} summary={summary} placement={placement} />
  );
};

/** Opens the campaign page and records the tap with its placement. */
const useOpenCampaign = (
  campaign: CampaignEntry,
  placement: CampaignBannerProperties["placement"],
) => {
  const router = useRouter();
  return () => {
    void registerCampaignTap(campaign, placement);
    const { route } = campaign;
    if (typeof route === "string" && route.startsWith("https://")) {
      onLinkPress(route as HttpsUrl, router);
    } else {
      router.push(route);
    }
  };
};

const CampaignButton = ({ campaign }: { campaign: CampaignEntry }) => {
  const openCampaign = useOpenCampaign(campaign, "support");
  // A fragment, so the parent's gap also spaces the "oder" from the donation
  // options that follow it.
  return (
    <>
      <UiButton
        label={SUPPORT_BUTTON_LABEL}
        color="accent"
        onPress={openCampaign}
      />
      <UiText size="lg">oder</UiText>
    </>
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
  const openCampaign = useOpenCampaign(campaign, placement);
  const colorScheme = useAppColorScheme();
  const colors = Colors[colorScheme];

  const percent = summary
    ? Math.min(100, Math.round((summary.totalRaised / summary.goal) * 100))
    : undefined;

  return (
    // Full width also inside centered layouts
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
        onPress={openCampaign}
      />
    </UiCard>
  );
};

export default CampaignBanner;

import { regionMapColors } from "@volksverpetzer/design-tokens/rn/shared";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform, View } from "react-native";

import { StatisticsIcon } from "#/components/Icons";
import {
  FirstPlaceIcon,
  SecondPlaceIcon,
  ThirdPlaceIcon,
} from "#/components/SvgIcons";
import UiPillToggle from "#/components/ui/UiPillToggle";
import UiSpace from "#/components/ui/UiSpace";
import UiText from "#/components/ui/UiText";
import { radii } from "#/constants/BorderRadius";
import Colors from "#/constants/Colors";
import { globalStyles } from "#/constants/GlobalStyles";
import { iconSizes } from "#/constants/IconSizes";
import { spacing } from "#/constants/Spacing";
import { getApiUrl } from "#/helpers/apiUrl";
import { getRegions } from "#/helpers/network/Action";
import type { RegionMetric } from "#/helpers/network/Action";
import { WEEK_IN_MS } from "#/helpers/utils/time";
import type { Region, RegionsByCode } from "#/types";

import Legend from "./Legend";

const weekNumber = Math.floor(Date.now() / WEEK_IN_MS);

// The server counts both over the last 7 days, per 100,000 inhabitants
// (vvp_app_server proxycache/services/analytics.py `REGION_METRICS`).
const METRICS = [
  {
    key: "shares",
    label: "Geteilt",
    description: "Geteilte Artikel pro 100.000 Einwohner, letzte 7 Tage",
  },
  {
    key: "views",
    label: "Gelesen",
    description: "Artikelaufrufe pro 100.000 Einwohner, letzte 7 Tage",
  },
] as const satisfies readonly {
  key: RegionMetric;
  label: string;
  description: string;
}[];

// Quartile colors of the server-rendered map (vvp_app_server
// proxycache/services/analytics.py `map`), highest quartile first. The image
// is a fixed PNG independent of app theme/variant, so the legend uses the
// fixed region-map tokens rather than the color scheme.
const MAP_LEGEND = [
  { text: "Vorreiter", color: regionMapColors.top },
  { text: "Überdurchschnittlich", color: regionMapColors.aboveAverage },
  { text: "Unterdurchschnittlich", color: regionMapColors.belowAverage },
  { text: "Schlusslicht", color: regionMapColors.bottom },
] as const;

// The server sends per-capita floats (`events / (population / 1e5)`),
// possibly in scientific notation for tiny values ("5e-05"). Parse them as
// full decimals so close values (12.9 vs 12.1) and values below 1 keep their
// order; anything that isn't a finite number becomes NaN and is sunk.
const parseValue = (value: string | undefined): number => {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? Number.NaN : Number(trimmed);
};

// Highest value first; regions without a usable value go last. Exact ties
// (and the unusable tail) are ordered by region code so the ranking doesn't
// depend on the CSV row order.
const compareRegions = (a: Region, b: Region): number => {
  const aFinite = Number.isFinite(a.value);
  const bFinite = Number.isFinite(b.value);
  if (aFinite !== bFinite) return aFinite ? -1 : 1;
  if (aFinite && a.value !== b.value) {
    return b.value - a.value;
  }
  return a.region < b.region ? -1 : a.region > b.region ? 1 : 0;
};

const parseRegionsData = async (metric: RegionMetric): Promise<Region[]> => {
  const csv = await getRegions(metric);
  const rows = csv.split("\n");
  const regions: RegionsByCode = {};
  for (const row of rows) {
    const [region, name, value] = row.split(",");
    if (!region.includes("DE")) continue;
    regions[region] = {
      region,
      name,
      value: parseValue(value),
    };
  }

  return Object.values(regions).sort(compareRegions);
};

const RegionMap = () => {
  const [metric, setMetric] = useState<RegionMetric>(METRICS[0].key);
  // Rankings already loaded, per server and metric, so switching back and
  // forth doesn't refetch and never shows one metric's ranking under the
  // other's label.
  const [rankings, setRankings] = useState<Record<string, Region[]>>({});
  const [apiUrl, setApiUrl] = useState(getApiUrl);
  const rankingKey = `${apiUrl} ${metric}`;
  const regionData = rankings[rankingKey];

  // FOSS builds can change the server address in Settings while this tab
  // stays mounted; pick it up when the tab regains focus so the map and the
  // ranking come from the new server.
  useFocusEffect(
    useCallback(() => {
      setApiUrl(getApiUrl());
    }, []),
  );

  useEffect(() => {
    if (regionData) return;
    // Ignore a response for a previous server or metric that resolves after
    // the current request, so it can't overwrite the fresh ranking.
    let current = true;
    parseRegionsData(metric).then((data) => {
      // A failed fetch yields no regions; leave it out so switching back
      // to this metric tries again.
      if (current && data.length > 0) {
        setRankings((previous) => ({ ...previous, [rankingKey]: data }));
      }
    });
    return () => {
      current = false;
    };
    // regionData is derived from rankingKey; refetching when it fills in
    // would be pointless.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rankingKey]);
  const corporate = Colors.light.primary;
  const primaryMuted = Colors.dark.primaryMuted;

  const { description } = METRICS.find(({ key }) => key === metric);

  return (
    <View
      style={{
        marginTop: -80,
        paddingBottom: 40,
        paddingTop: 80,
        backgroundColor: primaryMuted,
        borderRadius: radii.xxl,
        gap: spacing.md,
        overflow: "hidden",
        paddingHorizontal: spacing.xl,
      }}
    >
      <View
        style={[
          globalStyles.row,
          { justifyContent: "flex-start", gap: spacing.md },
        ]}
      >
        <StatisticsIcon name="map" size={iconSizes.lg} color="white" />
        <UiText size="xl" bold style={globalStyles.whiteText}>
          Bundesländer Statistiken
        </UiText>
      </View>
      <UiPillToggle<RegionMetric>
        options={METRICS}
        value={metric}
        onChange={setMetric}
        colors={{
          activeBackground: "white",
          activeText: corporate,
          inactiveBackground: Colors.dark.primary,
          inactiveText: "white",
        }}
      />
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          gap: spacing.xl,
          marginTop: spacing.sm,
        }}
      >
        <View style={{ flex: 1 }}>
          <Image
            source={{
              uri: `${apiUrl}/proxy/map?metric=${metric}&week=${weekNumber}`,
              // Not CORS-safelisted: sending it on web would force a
              // preflight the proxy doesn't answer.
              ...(Platform.OS !== "web" && {
                headers: { "Cache-Control": "max-age=604800" },
              }),
            }}
            cachePolicy="disk"
            contentFit="contain"
            transition={150}
            accessibilityLabel={`Deutschlandkarte: ${description}`}
            accessibilityHint="Bundesländer in vier Gruppen eingefärbt, siehe Legende"
            onError={(event) => console.error("Error loading image", event)}
            style={{
              width: "100%",
              aspectRatio: 3 / 4,
              backgroundColor: primaryMuted,
            }}
          />
          <UiSpace size={spacing.xl} />
          <View style={{ gap: spacing.sm }}>
            {MAP_LEGEND.map(({ text, color }) => (
              <Legend key={text} text={text} color={color} />
            ))}
          </View>
        </View>
        <View
          style={{
            flex: 1,
            gap: spacing.md,
          }}
        >
          <UiText size="lg" bold style={globalStyles.whiteText}>
            Ranking
          </UiText>
          <View style={{ gap: spacing.sm, paddingLeft: spacing.xs }}>
            {regionData?.slice(0, 3).map((region, index) => {
              const Icon =
                index === 0
                  ? FirstPlaceIcon
                  : index === 1
                    ? SecondPlaceIcon
                    : ThirdPlaceIcon;
              return (
                <View
                  key={region.region}
                  style={{
                    flexDirection: "row",
                    justifyContent: "flex-start",
                    alignItems: "flex-start",
                    width: 120,
                    borderRadius: 10,
                    height: 18,
                    backgroundColor: "white",
                  }}
                >
                  <Icon style={{ left: -8 }} />
                  <UiText size="xs" style={{ color: corporate }}>
                    {` ${region.name}`}
                  </UiText>
                </View>
              );
            })}
          </View>
          <View style={{ gap: spacing.xs }}>
            {regionData?.slice(3).map((region, idx) => (
              <UiText
                key={region.region}
                size="sm"
                style={[globalStyles.whiteText]}
              >
                {`${idx + 4}. ${region.name}`}
              </UiText>
            ))}
          </View>
        </View>
      </View>
      <UiText
        size="xs"
        style={[globalStyles.whiteText, { marginTop: spacing.sm }]}
      >
        {description}
      </UiText>
    </View>
  );
};

export default RegionMap;

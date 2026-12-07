import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { DownloadIcon, UploadIcon } from "#/components/Icons";
import UiPressable from "#/components/ui/UiPressable";
import UiText from "#/components/ui/UiText";
import {
  SETTINGS_ROW_MIN_HEIGHT,
  settingsTextStyle,
} from "#/components/views/SettingsList";
import Colors from "#/constants/Colors";
import { globalStyles } from "#/constants/GlobalStyles";
import { iconSizes } from "#/constants/IconSizes";
import FavoritesStore from "#/helpers/Stores/FavoritesStore";
import SourcesStore from "#/helpers/Stores/SourcesStore";
import { toast } from "#/helpers/toast";
import {
  isObjectRecord,
  isValidFavorites,
  sanitizeSources,
} from "#/helpers/utils/typePredicates";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";

const BackupView = () => {
  const [busy, setBusy] = useState<"export" | "import" | null>(null);
  const colorScheme = useAppColorScheme();
  const { primary, textMuted } = Colors[colorScheme];

  const handleExport = async () => {
    setBusy("export");
    try {
      const [favorites, sources] = await Promise.all([
        FavoritesStore.getAllFavorites(),
        SourcesStore.getAllSources(),
      ]);
      const date = new Date().toISOString().split("T")[0];
      const filename = `vvp_data_${date}.json`;
      const file = new File(Paths.document, filename);
      await file.write(JSON.stringify({ favorites, sources }, null, 2));
      await Sharing.shareAsync(file.uri, {
        mimeType: "application/json",
        dialogTitle: "Backup exportieren",
        UTI: "public.json",
      });
      toast.success("Export erfolgreich", "Deine Daten wurden exportiert.");
    } catch {
      toast.error("Export fehlgeschlagen", "Versuche es erneut.");
    } finally {
      setBusy(null);
    }
  };

  const handleImport = async () => {
    setBusy("import");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;

      const uri = result.assets?.[0]?.uri;
      if (!uri) {
        toast.error(
          "Ungültige Backup-Datei",
          "Das Format der Datei konnte nicht erkannt werden.",
        );
        return;
      }

      const content = await new File(uri).text();
      const data: unknown = JSON.parse(content);

      if (!isObjectRecord(data)) {
        toast.error(
          "Ungültige Backup-Datei",
          "Das Format der Datei konnte nicht erkannt werden.",
        );
        return;
      }

      const { favorites, sources } = data;

      if (favorites !== undefined && !isValidFavorites(favorites)) {
        toast.error(
          "Ungültige Backup-Datei",
          "Das Format der Datei konnte nicht erkannt werden.",
        );
        return;
      }
      // Unusable source entries are skipped, so they don't cost the user the
      // rest of the file. http:// sources (saved by older versions) are kept.
      const sanitized =
        sources === undefined ? undefined : sanitizeSources(sources);
      if (sources !== undefined && !sanitized) {
        toast.error(
          "Ungültige Backup-Datei",
          "Das Format der Datei konnte nicht erkannt werden.",
        );
        return;
      }
      // An empty map in the file is restored as is; a map whose every entry
      // was skipped leaves the stored sources alone.
      const restoreSources =
        sanitized !== undefined &&
        (Object.keys(sanitized.sources).length > 0 || sanitized.skipped === 0);
      if (!favorites && !restoreSources) {
        toast.error(
          "Ungültige Backup-Datei",
          "Das Format der Datei konnte nicht erkannt werden.",
        );
        return;
      }

      if (isValidFavorites(favorites)) {
        await FavoritesStore.replaceFavorites(favorites);
      }
      if (restoreSources) {
        await SourcesStore.setStoredSources(sanitized.sources);
      }

      const skipped = sanitized?.skipped ?? 0;
      toast.success(
        "Import erfolgreich",
        skipped === 0
          ? "Deine Daten wurden wiederhergestellt."
          : skipped === 1
            ? "Deine Daten wurden wiederhergestellt. Eine Quelle konnte nicht übernommen werden."
            : `Deine Daten wurden wiederhergestellt. ${skipped} Quellen konnten nicht übernommen werden.`,
      );
    } catch {
      toast.error("Import fehlgeschlagen", "Versuche es erneut.");
    } finally {
      setBusy(null);
    }
  };

  const rowStyle = [globalStyles.row, { minHeight: SETTINGS_ROW_MIN_HEIGHT }];

  return (
    <View>
      <UiPressable
        accessibilityRole="button"
        onPress={handleExport}
        disabled={!!busy}
        style={rowStyle}
      >
        <UiText
          size="base"
          style={[settingsTextStyle, { opacity: busy === "import" ? 0.4 : 1 }]}
        >
          Sammlung exportieren
        </UiText>
        {busy === "export" ? (
          <ActivityIndicator color={primary} size="small" />
        ) : (
          <UploadIcon size={iconSizes.sm} color={busy ? textMuted : primary} />
        )}
      </UiPressable>
      <UiPressable
        accessibilityRole="button"
        onPress={handleImport}
        disabled={!!busy}
        style={rowStyle}
      >
        <UiText
          size="base"
          style={[settingsTextStyle, { opacity: busy === "export" ? 0.4 : 1 }]}
        >
          Sammlung importieren
        </UiText>
        {busy === "import" ? (
          <ActivityIndicator color={primary} size="small" />
        ) : (
          <DownloadIcon
            size={iconSizes.sm}
            color={busy ? textMuted : primary}
          />
        )}
      </UiPressable>
    </View>
  );
};

export default BackupView;

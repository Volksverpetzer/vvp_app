import { StyleSheet } from "react-native";

import UiPillToggle from "#/components/ui/UiPillToggle";
import type { PillToggleOption } from "#/components/ui/UiPillToggle";
import Colors from "#/constants/Colors";
import { useAppColorScheme } from "#/hooks/useAppColorScheme";
import type { SearchOrder } from "#/types";

const ORDER_OPTIONS: readonly PillToggleOption<SearchOrder>[] = [
  { key: "relevance", label: "Relevanz" },
  { key: "newest", label: "Neueste" },
];

interface SearchOrderToggleProperties {
  value: SearchOrder;
  onChange: (order: SearchOrder) => void;
}

/** The centered "Relevanz / Neueste" switch above the search results. */
const SearchOrderToggle = ({
  value,
  onChange,
}: SearchOrderToggleProperties) => {
  const colorScheme = useAppColorScheme();
  const { primary, surfaceInput, textMuted } = Colors[colorScheme];
  return (
    <UiPillToggle<SearchOrder>
      options={ORDER_OPTIONS}
      value={value}
      onChange={onChange}
      style={styles.toggle}
      colors={{
        activeBackground: primary,
        activeText: "white",
        inactiveBackground: surfaceInput,
        inactiveText: textMuted,
      }}
    />
  );
};

const styles = StyleSheet.create({
  toggle: {
    justifyContent: "center",
  },
});

export default SearchOrderToggle;

import { describe, expect, it, jest } from "@jest/globals";
import { renderHook } from "@testing-library/react-native";

import { useLargeFontScale } from "#/hooks/useLargeFontScale";

let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({
    width: 400,
    height: 800,
    scale: 2,
    fontScale: mockFontScale,
  }),
}));

describe("useLargeFontScale", () => {
  it.each([
    [1, false],
    // Android's 1.3 step stays in the regular range
    [1.3, false],
    // iOS XXXL
    [1.35, true],
    [2, true],
  ])("returns %s → %s", async (fontScale, expected) => {
    mockFontScale = fontScale;
    const { result } = await renderHook(() => useLargeFontScale());
    expect(result.current).toBe(expected);
  });
});

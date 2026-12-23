import { act, renderHook, waitFor } from "@testing-library/react-native";

import { useEngagementCount } from "#/hooks/useEngagementCount";
import type { HttpsUrl } from "#/types";

jest.mock("#/constants/Config", () => ({
  __esModule: true,
  default: { enableEngagement: true },
}));

const ONE: HttpsUrl = "https://example.com/one";
const TWO: HttpsUrl = "https://example.com/two";

type Props = { url: HttpsUrl; enabled?: boolean };

describe("useEngagementCount", () => {
  const fetcher = jest.fn<Promise<number>, [HttpsUrl?]>();

  // Builds a new array on every render, like the inline arrays callers pass.
  const renderCount = (initialProps: Props) =>
    renderHook(
      ({ url, enabled }: Props) =>
        useEngagementCount([{ url, title: "Title" }], fetcher, enabled),
      { initialProps },
    );

  beforeEach(() => {
    fetcher.mockReset();
    fetcher.mockResolvedValue(3);
  });

  it("does not fetch again when a re-render passes the same URLs", async () => {
    const { result, rerender } = await renderCount({ url: ONE });
    await waitFor(() => expect(result.current).toBe(3));

    // The article header re-renders four times a second while audio plays.
    for (let i = 0; i < 4; i++) await rerender({ url: ONE });

    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("fetches the new count when the URL changes", async () => {
    const { result, rerender } = await renderCount({ url: ONE });
    await waitFor(() => expect(result.current).toBe(3));

    fetcher.mockResolvedValue(8);
    await rerender({ url: TWO });

    await waitFor(() => expect(result.current).toBe(8));
    expect(fetcher).toHaveBeenLastCalledWith(TWO);
  });

  it("fetches once enabled turns on", async () => {
    const { result, rerender } = await renderCount({
      url: ONE,
      enabled: false,
    });
    expect(fetcher).not.toHaveBeenCalled();

    await rerender({ url: ONE, enabled: true });

    await waitFor(() => expect(result.current).toBe(3));
  });

  it("ignores a slow answer for a previous URL", async () => {
    let answerOne: (count: number) => void = () => {};
    fetcher.mockImplementation((url) =>
      url === ONE
        ? new Promise((resolve) => (answerOne = resolve))
        : Promise.resolve(8),
    );
    const { result, rerender } = await renderCount({ url: ONE });
    await rerender({ url: TWO });
    await waitFor(() => expect(result.current).toBe(8));

    await act(() => answerOne(3));

    expect(result.current).toBe(8);
  });
});

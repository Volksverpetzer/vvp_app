import { fireEvent, render, waitFor } from "@testing-library/react-native";
import * as Linking from "expo-linking";

import PodcastShowNotes from "#/components/posts/PodcastShowNotes";
import { onLinkPress } from "#/helpers/Linking";

const mockRouter = { push: jest.fn() };

jest.mock("expo-router", () => ({
  useRouter: jest.fn(() => mockRouter),
}));

jest.mock("expo-linking", () => ({
  openURL: jest.fn(() => Promise.resolve()),
}));

jest.mock("#/helpers/Linking", () => ({
  onLinkPress: jest.fn(),
}));

jest.mock("#/hooks/useAppColorScheme", () => ({
  useAppColorScheme: jest.fn(() => "light"),
}));

const EPISODE_LINK = "https://volksverpetzer.podigee.io/25-folge-24";

const html =
  "<p>Beschreibung der Folge.</p>\n" +
  '<p>Quelle: <a href="https://example.com/quelle">Zur Quelle</a></p>\n' +
  '<p>Outro<br>Mail: <a href="mailto:info@example.com">Schreib uns</a></p>';

describe("PodcastShowNotes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders every paragraph of the show notes, not only the intro", async () => {
    const { getByText } = await render(
      <PodcastShowNotes
        html={html}
        episodeLink={EPISODE_LINK}
        horizontalPadding={32}
      />,
    );
    expect(getByText("Beschreibung der Folge.")).toBeTruthy();
    expect(getByText("Zur Quelle")).toBeTruthy();
    expect(getByText("Schreib uns")).toBeTruthy();
  });

  it("opens web links like article links, with the episode as context", async () => {
    const { getByText } = await render(
      <PodcastShowNotes
        html={html}
        episodeLink={EPISODE_LINK}
        horizontalPadding={32}
      />,
    );
    fireEvent.press(getByText("Zur Quelle"));
    expect(onLinkPress).toHaveBeenCalledWith(
      "https://example.com/quelle",
      mockRouter,
      EPISODE_LINK,
    );
  });

  it("hands mailto: links to the OS", async () => {
    const { getByText } = await render(
      <PodcastShowNotes
        html={html}
        episodeLink={EPISODE_LINK}
        horizontalPadding={32}
      />,
    );
    fireEvent.press(getByText("Schreib uns"));
    expect(Linking.openURL).toHaveBeenCalledWith("mailto:info@example.com");
    expect(onLinkPress).not.toHaveBeenCalled();
  });

  it("warns instead of throwing when the OS can't open a mailto: link", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const error = new Error("no mail app");
    jest.mocked(Linking.openURL).mockRejectedValueOnce(error);
    const { getByText } = await render(
      <PodcastShowNotes
        html={html}
        episodeLink={EPISODE_LINK}
        horizontalPadding={32}
      />,
    );
    fireEvent.press(getByText("Schreib uns"));
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith(
        "Failed to open link:",
        "mailto:info@example.com",
        error,
      ),
    );
    warn.mockRestore();
  });

  it("ignores links it can't open, also without an episode link", async () => {
    const { getByText } = await render(
      <PodcastShowNotes
        html='<p><a href="tel:+491234">Ruf an</a></p>'
        horizontalPadding={32}
      />,
    );
    fireEvent.press(getByText("Ruf an"));
    expect(onLinkPress).not.toHaveBeenCalled();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });
});

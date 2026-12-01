import { fireEvent, render } from "@testing-library/react-native";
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
});

import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render } from "@testing-library/react-native";

import InstaReelCard from "#/components/posts/insta/InstaReelCard";
import ReelVideo from "#/components/posts/insta/ReelVideo";
import { toAppInstaUrl } from "#/components/posts/insta/instaShared";
import Config from "#/constants/Config";
import ContentStore from "#/helpers/Stores/ContentStore";
import { registerPostInteraction } from "#/helpers/network/Analytics";
import type { InstaPostProperties } from "#/types";

const mockRouter = { push: jest.fn() };

jest.mock("expo-router", () => ({
  useRouter: jest.fn(() => mockRouter),
}));

jest.mock("#/components/posts/insta/ReelVideo", () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

jest.mock("#/helpers/network/Analytics", () => ({
  registerPostInteraction: jest.fn(),
}));

jest.mock("#/helpers/Stores/ContentStore", () => ({
  __esModule: true,
  default: { setStoredInstaPost: jest.fn() },
}));

const reel: InstaPostProperties = {
  id: "reel1",
  media_type: "VIDEO",
  media_url: "https://volksverpetzer-app.de/proxy/media_url?hash=v",
  thumbnail_url: "https://volksverpetzer-app.de/proxy/media_url?hash=t",
  video_url: "https://vvp-video.b-cdn.net/reels/volksverpetzer/reel1.mp4",
  caption: "Ein kurzer Clip über einen Faktencheck",
  timestamp: "2026-12-01T10:00:00+0000",
  permalink: "https://www.instagram.com/reel/ABC/",
};

const reelVideoProps = () =>
  (ReelVideo as unknown as jest.Mock).mock.calls.at(-1)[0] as {
    videoUrl: string;
    thumbnailUrl?: string;
    postId?: string;
    onPlay: () => void;
  };

describe("toAppInstaUrl", () => {
  it("maps post and reel links to the app's insta path", () => {
    expect(
      toAppInstaUrl("https://www.instagram.com/p/X1/", "https://vvp.de"),
    ).toBe("https://vvp.de/insta/X1/");
    expect(
      toAppInstaUrl("https://www.instagram.com/reel/X2/", "https://vvp.de"),
    ).toBe("https://vvp.de/insta/X2/");
  });
});

describe("InstaReelCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("passes the Bunny video and the cover to the player", async () => {
    await render(<InstaReelCard {...reel} inView />);

    expect(reelVideoProps()).toMatchObject({
      videoUrl: reel.video_url,
      thumbnailUrl: reel.thumbnail_url,
      postId: "reel1",
    });
  });

  it("opens the detail screen from 'mehr'", async () => {
    const { getByText } = await render(<InstaReelCard {...reel} />);

    await fireEvent.press(getByText("mehr"));

    expect(mockRouter.push).toHaveBeenCalledWith("/insta/reel1");
    // Stored first, so the detail screen gets this post with its video_url
    // instead of an older snapshot.
    expect(ContentStore.setStoredInstaPost).toHaveBeenCalledWith(
      "reel1",
      expect.objectContaining({ video_url: reel.video_url }),
    );
  });

  it("counts a play and stores the post when the video starts", async () => {
    await render(<InstaReelCard {...reel} />);
    expect(registerPostInteraction).not.toHaveBeenCalled();

    await act(() => {
      reelVideoProps().onPlay();
    });

    expect(registerPostInteraction).toHaveBeenCalledWith(
      `${Config.wpUrl}/insta/ABC/`,
      "instagram",
      "play",
    );
    expect(ContentStore.setStoredInstaPost).toHaveBeenCalledWith(
      "reel1",
      expect.objectContaining({ video_url: reel.video_url }),
    );
  });
});

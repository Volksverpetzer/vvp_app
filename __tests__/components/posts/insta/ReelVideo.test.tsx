import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as ExpoVideo from "expo-video";

import ReelVideo from "#/components/posts/insta/ReelVideo";

jest.mock("expo-image", () => ({
  __esModule: true,
  Image: "Image",
}));

const { mockPlayer } = ExpoVideo as unknown as {
  mockPlayer: { play: jest.Mock; pause: jest.Mock };
};
const useVideoPlayer = ExpoVideo.useVideoPlayer as unknown as jest.Mock;

const VIDEO = "https://vvp-video.b-cdn.net/reels/pruefpunkt/1.mp4";
const THUMB = "https://volksverpetzer-app.de/proxy/media_url?hash=x";

describe("ReelVideo", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows cover and no player before tap", async () => {
    await render(
      <ReelVideo videoUrl={VIDEO} thumbnailUrl={THUMB} title="Clip" />,
    );

    expect(
      screen.getByLabelText("Instagram Video abspielen: Clip"),
    ).toBeTruthy();
    expect(screen.getByTestId("reel-cover").props.source).toEqual({
      uri: THUMB,
    });
    expect(useVideoPlayer).not.toHaveBeenCalled();
    expect(screen.queryByTestId("reel-video-view")).toBeNull();
  });

  it("renders without thumbnail", async () => {
    await render(<ReelVideo videoUrl={VIDEO} title="Clip" />);

    expect(
      screen.getByLabelText("Instagram Video abspielen: Clip"),
    ).toBeTruthy();
  });

  it("tap creates player, plays and calls onPlay", async () => {
    const onPlay = jest.fn();
    await render(<ReelVideo videoUrl={VIDEO} title="Clip" onPlay={onPlay} />);

    await fireEvent.press(
      screen.getByLabelText("Instagram Video abspielen: Clip"),
    );

    expect(useVideoPlayer.mock.calls[0][0]).toBe(VIDEO);
    expect(mockPlayer.play).toHaveBeenCalled();
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("reel-video-view")).toBeTruthy();
  });

  it("pauses when scrolled out of view", async () => {
    const { rerender } = await render(
      <ReelVideo videoUrl={VIDEO} title="Clip" inView />,
    );
    await fireEvent.press(
      screen.getByLabelText("Instagram Video abspielen: Clip"),
    );
    expect(mockPlayer.pause).not.toHaveBeenCalled();

    await rerender(<ReelVideo videoUrl={VIDEO} title="Clip" inView={false} />);

    expect(mockPlayer.pause).toHaveBeenCalled();
  });
});

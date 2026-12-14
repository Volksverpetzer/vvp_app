import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as ExpoVideo from "expo-video";

import ReelVideo from "#/components/posts/insta/ReelVideo";
import {
  clearVisiblePosts,
  publishVisiblePosts,
} from "#/helpers/feedVisibility";

let mockFocused = true;
jest.mock("expo-router/react-navigation", () => ({
  useIsFocused: () => mockFocused,
}));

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
    mockFocused = true;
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

  it("pauses when the feed scrolls it out of view", async () => {
    await render(<ReelVideo videoUrl={VIDEO} title="Clip" postId="r1" />);
    await fireEvent.press(
      screen.getByLabelText("Instagram Video abspielen: Clip"),
    );
    await act(() => {
      publishVisiblePosts("feed", ["r1"]);
    });
    expect(mockPlayer.pause).not.toHaveBeenCalled();

    await act(() => {
      publishVisiblePosts("feed", ["other"]);
    });

    expect(mockPlayer.pause).toHaveBeenCalled();
    clearVisiblePosts("feed");
  });

  it("keeps playing where no list reports visibility", async () => {
    await render(<ReelVideo videoUrl={VIDEO} title="Clip" postId="r2" />);
    await fireEvent.press(
      screen.getByLabelText("Instagram Video abspielen: Clip"),
    );

    await act(() => {
      publishVisiblePosts("feed", ["other"]);
    });

    expect(mockPlayer.pause).not.toHaveBeenCalled();
    clearVisiblePosts("feed");
  });

  it("pauses when its screen loses focus", async () => {
    await render(<ReelVideo videoUrl={VIDEO} title="Clip" />);
    await fireEvent.press(
      screen.getByLabelText("Instagram Video abspielen: Clip"),
    );
    expect(mockPlayer.pause).not.toHaveBeenCalled();

    mockFocused = false;
    await screen.rerender(<ReelVideo videoUrl={VIDEO} title="Clip" />);

    expect(mockPlayer.pause).toHaveBeenCalled();
  });

  it("shows the cover again when it gets another video", async () => {
    await render(<ReelVideo videoUrl={VIDEO} title="Clip" />);
    await fireEvent.press(
      screen.getByLabelText("Instagram Video abspielen: Clip"),
    );
    useVideoPlayer.mockClear();

    const OTHER = "https://vvp-video.b-cdn.net/reels/pruefpunkt/2.mp4";
    await screen.rerender(<ReelVideo videoUrl={OTHER} title="Other" />);

    expect(
      screen.getByLabelText("Instagram Video abspielen: Other"),
    ).toBeTruthy();
    expect(screen.queryByTestId("reel-video-view")).toBeNull();
    expect(useVideoPlayer).not.toHaveBeenCalled();
  });
});

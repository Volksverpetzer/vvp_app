import { act, fireEvent, render } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

import InstaPostCard, {
  resetReportedSwipes,
} from "#/components/posts/insta/InstaPostCard";
import InstaPostDetail from "#/components/posts/insta/InstaPostDetail";
import InstaPostImage from "#/components/posts/insta/InstaPostImage";
import ReelVideo from "#/components/posts/insta/ReelVideo";
import Config from "#/constants/Config";
import { registerPostInteraction } from "#/helpers/network/Analytics";
import { registerViews } from "#/helpers/network/Engagement";
import type { InstaPostProperties } from "#/types";

const mockRouter = { push: jest.fn(), back: jest.fn() };
const mockHyperlink = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: jest.fn(() => mockRouter),
}));

jest.mock("react-native-hyperlink", () => ({
  Hyperlink: (props: { children: ReactNode; linkStyle: object }) => {
    mockHyperlink(props);
    return <>{props.children}</>;
  },
}));

jest.mock("#/components/posts/insta/ReelVideo", () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

jest.mock("#/components/posts/insta/InstaPostImage", () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

jest.mock("#/hooks/useAppColorScheme", () => ({
  useAppColorScheme: () => "dark",
  useCorporateColor: () => "#2E769C",
  useLinkColor: () => "#4A9CC7",
}));

jest.mock("#/hooks/useFeedDimensions", () => ({
  useFeedDimensions: () => ({ width: 300 }),
}));

jest.mock("#/helpers/network/Analytics", () => ({
  registerPostInteraction: jest.fn(),
}));

jest.mock("#/helpers/network/Engagement", () => ({
  registerViews: jest.fn(),
}));

jest.mock("#/helpers/Stores/ContentStore", () => ({
  __esModule: true,
  default: { setStoredInstaPost: jest.fn() },
}));

/** Fires the mocked image's onFirstLoad, as the real image does once loaded. */
const loadImage = async () => {
  const { onFirstLoad } = (
    InstaPostImage as unknown as jest.Mock
  ).mock.calls.at(-1)[0];
  await act(() => onFirstLoad());
};

/** Fires the mocked image's onPageChange, as a swipe to another photo does. */
const swipe = async () => {
  const { onPageChange } = (
    InstaPostImage as unknown as jest.Mock
  ).mock.calls.at(-1)[0];
  await act(() => onPageChange());
};

const post: InstaPostProperties = {
  id: "insta1",
  permalink: "https://www.instagram.com/p/abc/",
  media_url: "https://example.com/a.jpg",
  caption: "Ein Instagram-Post mit https://example.com",
  media_type: "IMAGE",
  timestamp: "2026-10-01T00:00:00Z",
};

describe("InstaPostCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetReportedSwipes();
  });

  it("shows the 'mehr' label in the link color", async () => {
    const { getByText } = await render(<InstaPostCard {...post} />);
    expect(StyleSheet.flatten(getByText("mehr").props.style).color).toBe(
      "#4A9CC7",
    );
  });

  it("opens the post when pressed, leaving the open to the detail screen", async () => {
    const { getByText } = await render(<InstaPostCard {...post} />);
    await fireEvent.press(getByText("mehr"));
    expect(mockRouter.push).toHaveBeenCalledWith("/insta/insta1");
    expect(registerPostInteraction).not.toHaveBeenCalled();
  });

  it("sends nothing when the card is only scrolled into view", async () => {
    await render(<InstaPostCard {...post} inView />);
    await loadImage();

    expect(registerPostInteraction).not.toHaveBeenCalled();
    expect(registerViews).not.toHaveBeenCalled();
  });

  it("counts a swipe to another photo once per card", async () => {
    await render(<InstaPostCard {...post} inView />);
    await swipe();
    await swipe();

    expect(registerPostInteraction).toHaveBeenCalledTimes(1);
    expect(registerPostInteraction).toHaveBeenCalledWith(
      `${Config.wpUrl}/insta/abc/`,
      "instagram",
      "swipe",
    );
    expect(registerViews).not.toHaveBeenCalled();
  });

  // Feed cards sit in a virtualized list and unmount when scrolled far away.
  it("doesn't count the same post again after the card remounts", async () => {
    const first = await render(<InstaPostCard {...post} inView />);
    await swipe();
    await first.unmount();

    await render(<InstaPostCard {...post} inView />);
    await swipe();

    expect(registerPostInteraction).toHaveBeenCalledTimes(1);
  });

  it("counts a swipe on a different post", async () => {
    await render(<InstaPostCard {...post} inView />);
    await swipe();
    await render(<InstaPostCard {...post} id="insta2" inView />);
    await swipe();

    expect(registerPostInteraction).toHaveBeenCalledTimes(2);
  });
});

describe("InstaPostDetail", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetReportedSwipes();
  });

  it("sends nothing before the user swipes", async () => {
    await render(<InstaPostDetail {...post} />);
    expect(registerPostInteraction).not.toHaveBeenCalled();
  });

  it("counts a swipe to another photo once per screen visit", async () => {
    await render(<InstaPostDetail {...post} />);
    await swipe();
    await swipe();

    expect(registerPostInteraction).toHaveBeenCalledTimes(1);
    expect(registerPostInteraction).toHaveBeenCalledWith(
      `${Config.wpUrl}/insta/abc/`,
      "instagram",
      "swipe",
    );
  });

  it("counts a swipe on each visit, apart from the feed card's", async () => {
    // The feed card's once-per-post rule doesn't apply here: each visit counts.
    for (const element of [
      <InstaPostCard key="card" {...post} inView />,
      <InstaPostDetail key="visit1" {...post} />,
      <InstaPostDetail key="visit2" {...post} />,
    ]) {
      const screen = await render(element);
      await swipe();
      await screen.unmount();
    }

    expect(registerPostInteraction).toHaveBeenCalledTimes(3);
  });

  it("counts a swipe again when the screen switches to another post", async () => {
    const other: InstaPostProperties = {
      ...post,
      id: "insta2",
      permalink: "https://www.instagram.com/p/def/",
    };
    const screen = await render(<InstaPostDetail {...post} />);
    await swipe();
    await screen.rerender(<InstaPostDetail {...other} />);
    await swipe();
    await swipe();

    expect(registerPostInteraction).toHaveBeenCalledTimes(2);
    expect(registerPostInteraction).toHaveBeenLastCalledWith(
      `${Config.wpUrl}/insta/def/`,
      "instagram",
      "swipe",
    );
  });

  it("colors caption links with the link color", async () => {
    const { getByText } = await render(<InstaPostDetail {...post} />);
    expect(getByText(post.caption)).toBeTruthy();
    expect(mockHyperlink).toHaveBeenCalledWith(
      expect.objectContaining({ linkStyle: { color: "#4A9CC7" } }),
    );
  });
});

describe("InstaPostDetail with a Reel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("plays the Reel instead of showing photos", async () => {
    const video_url =
      "https://vvp-video.b-cdn.net/reels/volksverpetzer/insta1.mp4";
    await render(
      <InstaPostDetail {...post} media_type="VIDEO" video_url={video_url} />,
    );

    expect(ReelVideo).toHaveBeenCalledWith(
      expect.objectContaining({ videoUrl: video_url }),
      undefined,
    );
    expect(InstaPostImage).not.toHaveBeenCalled();
  });

  it("shows only the cover of a Reel that has no Bunny video", async () => {
    await render(
      <InstaPostDetail
        {...post}
        media_type="VIDEO"
        media_url="https://scontent.cdninstagram.com/v.mp4"
        thumbnail_url="https://scontent.cdninstagram.com/t.jpg"
      />,
    );

    expect(ReelVideo).not.toHaveBeenCalled();
    expect(
      (InstaPostImage as unknown as jest.Mock).mock.calls.at(-1)[0],
    ).toEqual(
      expect.objectContaining({
        photos: ["https://scontent.cdninstagram.com/t.jpg"],
      }),
    );
  });

  it("keeps showing photos for image posts", async () => {
    await render(<InstaPostDetail {...post} />);

    expect(InstaPostImage).toHaveBeenCalled();
    expect(ReelVideo).not.toHaveBeenCalled();
  });
});

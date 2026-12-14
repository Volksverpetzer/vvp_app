import { useCallback } from "react";

import Loader from "#/components/loader/Loader";
import { instaCardFor } from "#/components/posts/insta/instaCard";
import ContentStore from "#/helpers/Stores/ContentStore";
import { fetchInstaPostFromAnyAccount } from "#/helpers/utils/instaPost";
import type { InstaPostProperties } from "#/types";

interface LoadProperties {
  id: string;
  inView?: boolean;
}

/**
 * This component takes an Instagram post ID as a property, fetches the post data from the API,
 * and renders the InstaPost component with the fetched data. While the data is being fetched,
 * it displays an animated loading indicator.
 */
const LoadInstaPost = (properties: LoadProperties) => {
  const { id, inView = true } = properties;

  const loadInstaPost = useCallback(
    (postId: string) => fetchInstaPostFromAnyAccount(postId),
    [],
  );

  const handleLoaded = useCallback(
    (post: InstaPostProperties) => {
      ContentStore.setStoredInstaPost(id, post);
    },
    [id],
  );

  const renderPost = useCallback(
    (post: InstaPostProperties) => {
      const Card = instaCardFor(post);
      return <Card inView={inView} {...post} />;
    },
    [inView],
  );

  return (
    <Loader
      keyValue={id}
      load={loadInstaPost}
      onLoaded={handleLoaded}
      render={renderPost}
      loadingText="Lade Instagram Beitrag..."
    />
  );
};

export default LoadInstaPost;

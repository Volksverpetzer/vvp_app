import { Achievements } from "#/helpers/Achievements";
import BaseStore from "#/helpers/Storage";
import { isHttpsUrl } from "#/helpers/utils/networking";
import type { HttpsUrl, StoredSourceUrl, StoredSources } from "#/types";

// Every change reads the whole object, edits it and writes it back. Running
// two at once (e.g. two source links tapped in quick succession) would let
// the later write drop the earlier change, so changes run one after another.
let pendingWrite: Promise<void> = Promise.resolve();
const serialized = (change: () => Promise<void>): Promise<void> => {
  const run = pendingWrite.then(change, change);
  pendingWrite = run.catch(() => undefined);
  return run;
};

const SourcesStore = {
  sourcesKey: "sources",

  onAddSource(source: HttpsUrl, slug: string, text?: string): Promise<void> {
    // The type isn't checked at runtime; a non-https key would make the
    // exported backup fail to import in older app versions.
    if (!isHttpsUrl(source)) {
      console.warn("Not saving non-https source:", source);
      return Promise.resolve();
    }
    return serialized(async () => {
      try {
        const storedSourcesJson =
          (await BaseStore.getItem(this.sourcesKey)) ?? undefined;
        const storedSources: StoredSources = BaseStore.parseJSON(
          storedSourcesJson,
          {},
        );
        const date = new Date().toISOString();
        await BaseStore.setItem(
          this.sourcesKey,
          JSON.stringify({ ...storedSources, [source]: { slug, text, date } }),
        );
        Achievements.setAchievementValue("checksource");
      } catch (error) {
        console.error("Error adding source:", error);
      }
    });
  },

  async getAllSources(): Promise<StoredSources> {
    try {
      const storedSourcesJson =
        (await BaseStore.getItem(this.sourcesKey)) ?? undefined;
      return BaseStore.parseJSON(storedSourcesJson, {});
    } catch (error) {
      console.error("Error retrieving sources:", error);
      return {};
    }
  },

  setStoredSources(sources: StoredSources): Promise<void> {
    return serialized(async () => {
      try {
        await BaseStore.setItem(this.sourcesKey, JSON.stringify(sources));
      } catch (error) {
        console.error("Error saving sources:", error);
      }
    });
  },

  removeSource(source: StoredSourceUrl): Promise<void> {
    return serialized(async () => {
      try {
        const storedSourcesJson =
          (await BaseStore.getItem(this.sourcesKey)) ?? undefined;
        const storedSources: StoredSources = BaseStore.parseJSON(
          storedSourcesJson,
          {},
        );
        if (storedSources[source]) {
          const { [source]: _removed, ...rest } = storedSources;
          await BaseStore.setItem(this.sourcesKey, JSON.stringify(rest));
        }
      } catch (error) {
        console.error("Error removing source:", error);
      }
    });
  },
};

export default SourcesStore;

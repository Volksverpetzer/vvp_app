import Config from "#/constants/Config";
import { upgradeToHttps } from "#/helpers/utils/httpsUrl";
import {
  FetchError,
  createClient,
  get as netGet,
  post as netPost,
} from "#/helpers/utils/networking";
import type { AISearchResponse, HttpsUrl } from "#/types";

/** Fetch client for AI with Referer header set */
const intelligenceClient = createClient(Config.aiUrl, {
  Referer: Config.aiUrl,
});

/**
 * The IntelligenceAPI class provides methods for making HTTP requests and fetching data from an API.
 */
class IntelligenceAPI {
  private static client = intelligenceClient; // using AI client with Referer header

  /**
   * POST request wrapper.
   */
  static post<T, D>(path: string, data: D, signal?: AbortSignal): Promise<T> {
    return netPost<T, D>(
      this.client,
      path,
      data,
      undefined,
      signal ? { signal } : undefined,
    );
  }

  /**
   * GET request wrapper
   */
  static get<T>(path: string, signal?: AbortSignal): Promise<T> {
    return netGet<T>(this.client, path, signal ? { signal } : undefined);
  }

  /**
   * Performs an AI search based on a query.
   */
  static async vectorSearch(
    query: string,
    signal?: AbortSignal,
  ): Promise<AISearchResponse[]> {
    const rawResponse = await this.post<
      {
        results: {
          id: string;
          title: string;
          excerpt: string;
          url: HttpsUrl;
          distance: number;
          rerank_score: number | null;
          /** ISO 8601; null or missing on older backends. */
          date?: string | null;
          image?: string | null;
        }[];
      },
      { query: string; n_results: number }
    >("/api/vector-search/", { query, n_results: 20 }, signal);
    return rawResponse.results.map((item) => {
      const image = upgradeToHttps(item.image);
      const hasDate = !!item.date && !Number.isNaN(Date.parse(item.date));
      return {
        url: item.url,
        text: item.excerpt,
        title: item.title,
        ...(hasDate ? { date: item.date } : {}),
        ...(image ? { image } : {}),
      };
    });
  }

  /**
   * Related articles for a URL. A URL the backend hasn't indexed (yet)
   * answers 404, which just means "no recommendations".
   *
   * @param site backend site key (a WordPress feed's `aiSite`, e.g. "vvp" or
   *   "pp") to only get recommendations from that site; omit for no filter.
   */
  static async recommendations(
    url: HttpsUrl,
    signal?: AbortSignal,
    site?: string,
  ): Promise<{ results: { url: string; title: string }[] }> {
    const siteParameter = site ? `&site=${encodeURIComponent(site)}` : "";
    try {
      return await netGet<{ results: { url: string; title: string }[] }>(
        this.client,
        `/api/recommend/?url=${encodeURIComponent(url)}${siteParameter}`,
        { signal, silentStatuses: [404] },
      );
    } catch (error) {
      if (error instanceof FetchError && error.status === 404) {
        return { results: [] };
      }
      throw error;
    }
  }
}

export default IntelligenceAPI;

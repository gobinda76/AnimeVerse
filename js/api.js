import { DAYS_OF_WEEK, DEFAULT_CONFIG } from './config.js';
import { getSettings } from './storage.js';
import { FALLBACK_ANIME_LIST, filterFallbackCatalog } from './fallback.js';

const memoryCache = new Map();

function getCached(key) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value, ttlMs = DEFAULT_CONFIG.cacheTtlMs) {
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

export function clearApiCache() {
  memoryCache.clear();
}

function getCurrentSeasonAndYear(date = new Date()) {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  if (month <= 3) return { season: 'WINTER', seasonYear: year };
  if (month <= 6) return { season: 'SPRING', seasonYear: year };
  if (month <= 9) return { season: 'SUMMER', seasonYear: year };
  return { season: 'FALL', seasonYear: year };
}

function combineSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);

  const onAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
    },
  };
}

/**
 * Robust AniList GraphQL client with timeout, AbortController support,
 * HTTP status & rate-limit handling, and GraphQL error checking.
 */
export async function queryAniList(query, variables = {}, options = {}) {
  const { signal: externalSignal, cacheKey, ttlMs = DEFAULT_CONFIG.cacheTtlMs } = options;

  if (cacheKey) {
    const cached = getCached(cacheKey);
    if (cached) return cached;
  }

  const endpoint = getSettings().anilistEndpoint || DEFAULT_CONFIG.anilistEndpoint;
  const { signal, cleanup } = combineSignal(externalSignal, DEFAULT_CONFIG.requestTimeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables }),
      signal,
    });

    if (response.status === 429) {
      throw new Error('AniList rate limit reached. Please wait a moment and try again.');
    }

    if (!response.ok) {
      throw new Error(`AniList API error (HTTP ${response.status}).`);
    }

    const json = await response.json();
    if (Array.isArray(json.errors) && json.errors.length > 0) {
      throw new Error(json.errors[0].message || 'GraphQL query failed.');
    }

    if (!json.data) {
      throw new Error('Unexpected empty response from AniList.');
    }

    if (cacheKey) setCached(cacheKey, json.data, ttlMs);
    return json.data;
  } finally {
    cleanup();
  }
}

const CARD_FIELDS = `
  id
  title { english romaji native userPreferred }
  coverImage { extraLarge large color }
  bannerImage
  episodes
  duration
  season
  seasonYear
  startDate { year month day }
  format
  status
  genres
  averageScore
  popularity
  description(asHtml: false)
  studios(isMain: true) { nodes { name } }
  trailer { id site thumbnail }
  nextAiringEpisode { airingAt episode timeUntilAiring }
`;

const DETAILS_FIELDS = `
  ${CARD_FIELDS}
  source
  meanScore
  favourites
  hashtag
  siteUrl
  recommendations(page: 1, perPage: 8, sort: [RATING_DESC]) {
    nodes {
      mediaRecommendation {
        id
        title { english romaji native userPreferred }
        coverImage { extraLarge large color }
        format
        status
        episodes
        averageScore
        seasonYear
        genres
      }
    }
  }
  relations {
    edges {
      relationType(version: 2)
      node {
        id
        type
        title { english romaji native userPreferred }
        coverImage { large }
        format
        status
        seasonYear
      }
    }
  }
`;

export async function fetchHomeSections() {
  const { season, seasonYear } = getCurrentSeasonAndYear();
  const cacheKey = `home_${season}_${seasonYear}`;
  const query = `
    query ($season: MediaSeason, $seasonYear: Int) {
      trending: Page(page: 1, perPage: 12) {
        media(type: ANIME, sort: TRENDING_DESC, isAdult: false) {
          ${CARD_FIELDS}
        }
      }
      seasonal: Page(page: 1, perPage: 12) {
        media(type: ANIME, season: $season, seasonYear: $seasonYear, sort: POPULARITY_DESC, isAdult: false) {
          ${CARD_FIELDS}
        }
      }
      topRated: Page(page: 1, perPage: 12) {
        media(type: ANIME, sort: SCORE_DESC, isAdult: false) {
          ${CARD_FIELDS}
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, { season, seasonYear }, { cacheKey });
    return {
      trending: data.trending?.media || [],
      seasonal: data.seasonal?.media || [],
      topRated: data.topRated?.media || [],
      seasonLabel: `${season.charAt(0) + season.slice(1).toLowerCase()} ${seasonYear}`,
      isFallback: false,
    };
  } catch (error) {
    console.warn('Home fetch failed, using fallback catalog:', error.message);
    return {
      trending: FALLBACK_ANIME_LIST,
      seasonal: FALLBACK_ANIME_LIST.slice(0, 6),
      topRated: [...FALLBACK_ANIME_LIST].sort((a, b) => (b.averageScore || 0) - (a.averageScore || 0)),
      seasonLabel: `${season.charAt(0) + season.slice(1).toLowerCase()} ${seasonYear}`,
      isFallback: true,
      errorMessage: error.message,
    };
  }
}

/**
 * Compute start/end Unix timestamps for the requested weekday in the user's local week.
 * Fixes the anime-koto bug where clicking Mon–Sun ignored the selected day.
 */
function getDayRangeSeconds(dayKey) {
  const target = DAYS_OF_WEEK.find((d) => d.key === dayKey) || DAYS_OF_WEEK[0];
  const now = new Date();
  const currentJsDay = now.getDay(); // 0 = Sun ... 6 = Sat
  // Normalize Monday = 0 ... Sunday = 6
  const currentOffset = (currentJsDay + 6) % 7;
  const targetOffset = (target.jsDay + 6) % 7;

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - currentOffset + targetOffset);

  const end = new Date(start);
  end.setHours(23, 59, 59, 999);

  return {
    startSec: Math.floor(start.getTime() / 1000),
    endSec: Math.floor(end.getTime() / 1000),
  };
}

export async function fetchScheduleForDay(dayKey, signal) {
  const { startSec, endSec } = getDayRangeSeconds(dayKey);
  const cacheKey = `schedule_${dayKey}_${Math.floor(startSec / 86400)}`;

  const query = `
    query ($start: Int, $end: Int) {
      Page(page: 1, perPage: 24) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          episode
          airingAt
          media {
            ${CARD_FIELDS}
            isAdult
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList(
      query,
      { start: startSec, end: endSec },
      { cacheKey, ttlMs: DEFAULT_CONFIG.scheduleCacheTtlMs, signal }
    );

    const seenIds = new Set();
    const entries = [];
    for (const row of data.Page?.airingSchedules || []) {
      if (!row?.media || row.media.isAdult) continue;
      if (seenIds.has(row.media.id)) continue;
      seenIds.add(row.media.id);
      entries.push({
        episode: row.episode,
        airingAt: row.airingAt,
        media: row.media,
      });
    }

    return { entries, isFallback: false };
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    console.warn(`Schedule fetch failed for ${dayKey}:`, error.message);
    return {
      entries: FALLBACK_ANIME_LIST.slice(0, 6).map((media, idx) => ({
        episode: idx + 1,
        airingAt: null,
        media,
      })),
      isFallback: true,
      errorMessage: error.message,
    };
  }
}

export async function fetchCatalog({
  search = '',
  genre = '',
  format = '',
  status = '',
  sort = 'TRENDING_DESC',
  page = 1,
  perPage = 18,
  signal,
} = {}) {
  const vars = {
    page,
    perPage,
    sort: [sort],
  };

  if (search.trim()) vars.search = search.trim();
  if (genre) vars.genre = genre;
  if (format) vars.format = format;
  if (status) vars.status = status;

  const cacheKey = `catalog_${JSON.stringify(vars)}`;
  const query = `
    query (
      $page: Int,
      $perPage: Int,
      $sort: [MediaSort],
      $search: String,
      $genre: String,
      $format: MediaFormat,
      $status: MediaStatus
    ) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          total
          currentPage
          lastPage
          hasNextPage
        }
        media(
          type: ANIME,
          isAdult: false,
          sort: $sort,
          search: $search,
          genre: $genre,
          format: $format,
          status: $status
        ) {
          ${CARD_FIELDS}
        }
      }
    }
  `;

  try {
    const data = await queryAniList(query, vars, { cacheKey, signal });
    return {
      media: data.Page?.media || [],
      pageInfo: data.Page?.pageInfo || {
        total: 0,
        currentPage: page,
        lastPage: page,
        hasNextPage: false,
      },
      isFallback: false,
    };
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    console.warn('Catalog fetch failed, using fallback:', error.message);
    return {
      ...filterFallbackCatalog({ search, genre, format, status, sort }),
      errorMessage: error.message,
    };
  }
}

export async function fetchAnimeDetails(id, signal) {
  const numericId = Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    throw new Error('Invalid anime ID.');
  }

  const cacheKey = `details_${numericId}`;
  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        ${DETAILS_FIELDS}
      }
    }
  `;

  try {
    const data = await queryAniList(query, { id: numericId }, { cacheKey, signal });
    if (!data.Media) throw new Error('Anime not found.');
    return { media: data.Media, isFallback: false };
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    const local = FALLBACK_ANIME_LIST.find((item) => item.id === numericId);
    if (local) return { media: local, isFallback: true, errorMessage: error.message };
    throw error;
  }
}

/* =====================================================================
 * Configurable AnimeDex Worker API Adapter (preserved from Animedex)
 * Endpoints: /home, /recent/:page, /search/:query, /anime/:id,
 *            /episode/:id, /recommendations/:title, /download/:id
 * ===================================================================== */

function buildAnimeDexUrl(path, overrideBaseUrl, overrideProxyUrl, forceProxy) {
  const settings = getSettings();
  const baseUrl = (overrideBaseUrl ?? settings.animeDexBaseUrl).replace(/\/+$/, '');
  const proxyUrl = overrideProxyUrl ?? settings.animeDexProxyUrl;
  const rawTarget = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

  if (forceProxy && proxyUrl) {
    return `${proxyUrl}${encodeURIComponent(rawTarget)}`;
  }
  return rawTarget;
}

export async function fetchAnimeDexJson(path, options = {}) {
  const settings = getSettings();
  const {
    baseUrl = settings.animeDexBaseUrl,
    proxyUrl = settings.animeDexProxyUrl,
    useProxy = settings.useAnimeDexProxy,
    timeoutMs = 7000,
    signal: externalSignal,
  } = options;

  const tryFetch = async (withProxy) => {
    const url = buildAnimeDexUrl(path, baseUrl, proxyUrl, withProxy);
    const { signal, cleanup } = combineSignal(externalSignal, timeoutMs);
    try {
      // Removed invalid browser-forbidden `referer` header that caused errors in legacy Animedex.
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal,
      });
      if (!response.ok) {
        const err = new Error(`HTTP ${response.status} from ${withProxy ? 'proxy' : 'worker'}`);
        err.status = response.status;
        throw err;
      }
      return await response.json();
    } finally {
      cleanup();
    }
  };

  try {
    return await tryFetch(useProxy);
  } catch (primaryErr) {
    if (!useProxy && proxyUrl && primaryErr.name !== 'AbortError') {
      try {
        return await tryFetch(true);
      } catch (proxyErr) {
        throw new Error(
          `Worker failed (${primaryErr.message}); proxy fallback failed (${proxyErr.message})`
        );
      }
    }
    throw primaryErr;
  }
}

export async function testAniListHealth(endpointOverride) {
  const started = performance.now();
  const target = endpointOverride || getSettings().anilistEndpoint;
  const { signal, cleanup } = combineSignal(null, 8000);
  try {
    const res = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: '{ Page(perPage: 1) { media(type: ANIME, sort: TRENDING_DESC) { id } } }',
      }),
      signal,
    });
    const latencyMs = Math.round(performance.now() - started);
    if (!res.ok) {
      return { ok: false, status: res.status, latencyMs, message: `Returned HTTP ${res.status}` };
    }
    const data = await res.json();
    const ok = Boolean(data?.data?.Page?.media?.length);
    return {
      ok,
      status: res.status,
      latencyMs,
      message: ok ? `Live (${latencyMs} ms)` : 'Unexpected GraphQL payload',
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: Math.round(performance.now() - started),
      message: err.message || 'Network error',
    };
  } finally {
    cleanup();
  }
}

export async function testAnimeDexHealth(baseUrl, proxyUrl, useProxy) {
  const started = performance.now();
  try {
    const data = await fetchAnimeDexJson(DEFAULT_CONFIG.animeDexPaths.home, {
      baseUrl,
      proxyUrl,
      useProxy,
      timeoutMs: 6500,
    });
    const latencyMs = Math.round(performance.now() - started);
    return {
      ok: Boolean(data),
      latencyMs,
      message: `Connected (${latencyMs} ms)`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - started),
      message: err.message || 'Unreachable',
    };
  }
}

export async function searchAnimeDexEpisodes(title, signal) {
  const settings = getSettings();
  if (!settings.enableStreamLookup) {
    return { disabled: true, results: [] };
  }
  const searchData = await fetchAnimeDexJson(
    `${DEFAULT_CONFIG.animeDexPaths.search}${encodeURIComponent(title)}?page=1`,
    { signal }
  );
  const results = Array.isArray(searchData?.results) ? searchData.results : [];
  if (!results.length) return { disabled: false, anime: null, episodes: [] };

  const match = results[0];
  const animeData = await fetchAnimeDexJson(
    `${DEFAULT_CONFIG.animeDexPaths.anime}${encodeURIComponent(match.id)}`,
    { signal }
  );
  const details = animeData?.results || animeData || {};
  return {
    disabled: false,
    anime: details,
    episodes: Array.isArray(details.episodes) ? details.episodes : [],
  };
}

export async function fetchAnimeDexEpisodeStream(episodeId, signal) {
  return await fetchAnimeDexJson(
    `${DEFAULT_CONFIG.animeDexPaths.episode}${encodeURIComponent(episodeId)}`,
    { signal }
  );
}

export async function fetchAnimeDexDownloads(episodeId, signal) {
  return await fetchAnimeDexJson(
    `${DEFAULT_CONFIG.animeDexPaths.download}${encodeURIComponent(episodeId)}`,
    { signal }
  );
}

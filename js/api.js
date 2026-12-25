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
  idMal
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
        idMal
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
        idMal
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

/**
 * Compute currently released episode count (matching MetaFetcher logic from Android snippet).
 */
export function computeReleasedEpisodesCount(media) {
  if (!media) return 0;
  const status = String(media.status || '').toUpperCase();
  const plannedTotal = Number(media.episodes) || 0;

  if (status === 'NOT_YET_RELEASED' || status === 'NOT YET AIRED') {
    return 0;
  }

  if (media.nextAiringEpisode && Number(media.nextAiringEpisode.episode) > 0) {
    return Math.max(0, Number(media.nextAiringEpisode.episode) - 1);
  }

  if (status === 'FINISHED' || status === 'FINISHED AIRING') {
    return plannedTotal > 0 ? plannedTotal : 12;
  }

  if (plannedTotal > 0) {
    return plannedTotal;
  }

  const sDate = media.startDate;
  if (sDate?.year) {
    const start = new Date(sDate.year, Math.max(0, (sDate.month || 1) - 1), sDate.day || 1);
    const diffMs = Date.now() - start.getTime();
    if (diffMs >= 0) {
      const weeks = Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000)) + 1;
      return Math.max(1, Math.min(weeks, 1500));
    }
  }

  return status === 'RELEASING' ? 1 : 0;
}

/**
 * Jikan v4 fallback metadata loader (matches Android MetaFetcher.fetchFromJikan).
 */
async function fetchFromJikanFallback(malId, signal) {
  const numericMalId = Number(malId);
  if (!Number.isFinite(numericMalId) || numericMalId <= 0) {
    throw new Error('Invalid MAL ID for Jikan fallback.');
  }

  const url = `${DEFAULT_CONFIG.jikanBaseUrl}/anime/${numericMalId}`;
  const { signal: combinedSignal, cleanup } = combineSignal(signal, 9000);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: combinedSignal,
    });
    if (!res.ok) {
      throw new Error(`Jikan API returned HTTP ${res.status}.`);
    }
    const root = await res.json();
    const d = root?.data;
    if (!d) throw new Error('Jikan returned empty anime data.');

    let status = 'FINISHED';
    if (/not yet aired/i.test(d.status || '')) status = 'NOT_YET_RELEASED';
    else if (/currently airing/i.test(d.status || '')) status = 'RELEASING';

    const startIso = d.aired?.from ? d.aired.from.slice(0, 10) : '';
    const [y, m, day] = startIso ? startIso.split('-').map(Number) : [d.year || 0, 1, 1];

    return {
      id: d.mal_id,
      idMal: d.mal_id,
      title: {
        english: d.title_english || d.title || 'Anime',
        romaji: d.title || d.title_english || 'Anime',
        native: d.title_japanese || '',
        userPreferred: d.title_english || d.title || 'Anime',
      },
      coverImage: {
        extraLarge: d.images?.jpg?.large_image_url || d.images?.jpg?.image_url || '',
        large: d.images?.jpg?.image_url || '',
      },
      bannerImage: d.images?.jpg?.large_image_url || '',
      episodes: d.episodes || null,
      duration: d.duration ? parseInt(d.duration, 10) || null : null,
      season: d.season ? String(d.season).toUpperCase() : null,
      seasonYear: d.year || y || null,
      startDate: { year: y || null, month: m || 1, day: day || 1 },
      format: d.type ? String(d.type).toUpperCase() : 'TV',
      status,
      source: d.source || '',
      genres: Array.isArray(d.genres) ? d.genres.map((g) => g.name).filter(Boolean) : [],
      averageScore: d.score ? Math.round(d.score * 10) : null,
      popularity: d.members || null,
      favourites: d.favorites || null,
      description: d.synopsis || 'No synopsis available.',
      studios: { nodes: Array.isArray(d.studios) ? d.studios.map((s) => ({ name: s.name })) : [] },
      trailer: d.trailer?.youtube_id ? { id: d.trailer.youtube_id, site: 'youtube' } : null,
      nextAiringEpisode: null,
      recommendations: { nodes: [] },
      relations: { edges: [] },
      siteUrl: d.url || '',
    };
  } finally {
    cleanup();
  }
}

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

function getDayRangeSeconds(dayKey) {
  const target = DAYS_OF_WEEK.find((d) => d.key === dayKey) || DAYS_OF_WEEK[0];
  const now = new Date();
  const currentJsDay = now.getDay();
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
    if (!data.Media) throw new Error('Anime not found on AniList.');
    return { media: data.Media, isFallback: false };
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    // Fallback to Jikan v4 (just like Android MetaFetcher.fetchFromJikan)
    try {
      const jikanMedia = await fetchFromJikanFallback(numericId, signal);
      setCached(cacheKey, { Media: jikanMedia });
      return { media: jikanMedia, isFallback: false, source: 'jikan' };
    } catch {
      const local = FALLBACK_ANIME_LIST.find((item) => item.id === numericId);
      if (local) return { media: local, isFallback: true, errorMessage: error.message };
      throw error;
    }
  }
}

/* =====================================================================
 * Anikoto + MegaPlay Streaming Resolution Pipeline
 * Mirrors the Android StreamPipeline:
 *   1. Anikoto API (/recent-anime or /search -> /series/{id}) -> s-2 embed
 *   2. MegaPlay MAL fallback:    {megaplay}/stream/mal/{malId}/{ep}/{lang}
 *   3. MegaPlay AniList fallback:{megaplay}/stream/ani/{animeId}/{ep}/{lang}
 * ===================================================================== */

function buildMegaPlayUrl(kind, id, epNum, lang = 'sub') {
  const base = (getSettings().megaplayBaseUrl || DEFAULT_CONFIG.megaplayBaseUrl).replace(/\/+$/, '');
  const audio = lang === 'dub' ? 'dub' : 'sub';
  return `${base}/stream/${kind}/${encodeURIComponent(String(id))}/${encodeURIComponent(String(epNum))}/${audio}`;
}

export function buildMegaPlayServers({ animeId, malId, epNum, lang = 'sub' }) {
  const servers = [];
  if (Number(malId) > 0) {
    servers.push({
      id: 'mal',
      label: 'Server 1 (MAL)',
      url: buildMegaPlayUrl('mal', malId, epNum, lang),
    });
  }
  if (Number(animeId) > 0) {
    servers.push({
      id: 'ani',
      label: servers.length ? 'Server 2 (AniList)' : 'Server 1 (AniList)',
      url: buildMegaPlayUrl('ani', animeId, epNum, lang),
    });
  }
  return servers;
}

/**
 * Optionally resolve Anikoto `s-2` episode embed via user-supplied CORS proxy
 * or direct request (when hosted behind a proxy that sets Access-Control-Allow-Origin).
 * Gracefully returns null without throwing if blocked by CORS or 404.
 */
async function tryResolveAnikotoEmbed({ animeId, malId, title, epNum, lang, signal }) {
  const settings = getSettings();
  const baseUrl = (settings.anikotoBaseUrl || DEFAULT_CONFIG.anikotoBaseUrl).replace(/\/+$/, '');
  const proxyUrl = settings.useAnimeDexProxy ? settings.animeDexProxyUrl : '';

  // Direct browser requests to anikotoapi.site lack CORS headers on public static hosts,
  // so only attempt if a proxy URL is explicitly configured by the user.
  if (!proxyUrl) return null;

  const cleanKeyword = String(title || '')
    .split(/[:\-–]/)[0]
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .trim()
    .slice(0, 25);

  const fetchJson = async (targetUrl) => {
    const finalUrl = `${proxyUrl}${encodeURIComponent(targetUrl)}`;
    const { signal: s, cleanup } = combineSignal(signal, 6000);
    try {
      const res = await fetch(finalUrl, { headers: { Accept: 'application/json' }, signal: s });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      cleanup();
    }
  };

  const cacheKey = `anikoto_series_${animeId}_${malId}`;
  let seriesData = getCached(cacheKey);

  if (!seriesData) {
    let targetSeriesId = '';
    // Match from documented /recent-anime endpoint
    const recent = await fetchJson(`${baseUrl}/recent-anime?page=1&per_page=30`);
    const rows = Array.isArray(recent?.data) ? recent.data : [];
    const match = rows.find(
      (item) =>
        (animeId && String(item.ani_id) === String(animeId)) ||
        (malId && String(item.mal_id) === String(malId)) ||
        (cleanKeyword &&
          String(item.title || '').toLowerCase().includes(cleanKeyword.toLowerCase()))
    );
    if (match?.id) {
      targetSeriesId = String(match.id);
    }

    if (!targetSeriesId && cleanKeyword) {
      // Also try legacy /search endpoint in case a custom mirror implements it
      const searchObj = await fetchJson(
        `${baseUrl}/search?keyword=${encodeURIComponent(cleanKeyword)}`
      );
      const results = searchObj?.results || searchObj?.data || [];
      if (Array.isArray(results) && results[0]) {
        targetSeriesId = String(results[0].id || results[0].series_id || '');
      }
    }

    if (!targetSeriesId) return null;
    const detailJson = await fetchJson(`${baseUrl}/series/${encodeURIComponent(targetSeriesId)}`);
    seriesData = detailJson?.data || detailJson || null;
    if (seriesData) setCached(cacheKey, seriesData, DEFAULT_CONFIG.scheduleCacheTtlMs);
  }

  const eps = Array.isArray(seriesData?.episodes) ? seriesData.episodes : [];
  const epObj = eps.find((e) => Number(e.number) === Number(epNum));
  if (!epObj) return null;

  const directEmbed = epObj.embed_url?.[lang];
  if (directEmbed && /^https?:\/\//i.test(directEmbed)) {
    return directEmbed;
  }
  if (epObj.episode_embed_id) {
    return buildMegaPlayUrl('s-2', epObj.episode_embed_id, epNum, lang).replace(
      `/${encodeURIComponent(String(epNum))}/`,
      '/'
    );
  }
  return null;
}

/**
 * Resolve playable stream servers for an anime episode.
 * Always returns ready-to-play MegaPlay MAL + AniList servers immediately,
 * and prepends Anikoto S-2 if resolved.
 */
export async function resolveStreamServers({ animeId, malId, title, epNum, lang = 'sub', signal }) {
  const servers = buildMegaPlayServers({ animeId, malId, epNum, lang });

  try {
    const anikotoUrl = await tryResolveAnikotoEmbed({ animeId, malId, title, epNum, lang, signal });
    if (anikotoUrl) {
      servers.unshift({
        id: 'anikoto-s2',
        label: 'Anikoto (S-2)',
        url: anikotoUrl,
      });
    }
  } catch {
    // Non-fatal: MegaPlay fallbacks are already populated
  }

  return servers;
}

/* =====================================================================
 * Health Diagnostics & Legacy AnimeDex Worker Adapter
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

export async function testMegaPlayHealth(baseUrlOverride) {
  const started = performance.now();
  const base = (baseUrlOverride || getSettings().megaplayBaseUrl).replace(/\/+$/, '');
  const testUrl = `${base}/stream/ani/154587/1/sub`;
  const { signal, cleanup } = combineSignal(null, 8000);
  try {
    const res = await fetch(testUrl, { method: 'GET', signal });
    const latencyMs = Math.round(performance.now() - started);
    if (!res.ok) {
      return { ok: false, latencyMs, message: `HTTP ${res.status}` };
    }
    return { ok: true, latencyMs, message: `Reachable (${latencyMs} ms)` };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - started),
      message: err.message || 'Unreachable',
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

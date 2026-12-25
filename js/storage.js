import { DEFAULT_CONFIG } from './config.js';

const WATCHLIST_KEY = 'animeverse_watchlist_v1';
const SETTINGS_KEY = 'animeverse_settings_v2';

export const WATCHLIST_STATUSES = [
  { value: 'watching', label: 'Watching' },
  { value: 'plan_to_watch', label: 'Plan to Watch' },
  { value: 'completed', label: 'Completed' },
];

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Validate that a user-provided endpoint URL uses http(s) and strip trailing slashes. */
export function normalizeBaseUrl(rawUrl, fallbackUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return fallbackUrl;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallbackUrl;
    }
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return fallbackUrl;
  }
}

function normalizeLang(lang) {
  return lang === 'dub' ? 'dub' : 'sub';
}

export function getSettings() {
  const stored = safeReadJson(SETTINGS_KEY, {});
  return {
    anilistEndpoint: normalizeBaseUrl(stored.anilistEndpoint, DEFAULT_CONFIG.anilistEndpoint),
    anikotoBaseUrl: normalizeBaseUrl(stored.anikotoBaseUrl, DEFAULT_CONFIG.anikotoBaseUrl),
    megaplayBaseUrl: normalizeBaseUrl(stored.megaplayBaseUrl, DEFAULT_CONFIG.megaplayBaseUrl),
    defaultAudioLang: normalizeLang(stored.defaultAudioLang || DEFAULT_CONFIG.defaultAudioLang),
    animeDexBaseUrl: normalizeBaseUrl(stored.animeDexBaseUrl, DEFAULT_CONFIG.animeDexBaseUrl),
    animeDexProxyUrl:
      typeof stored.animeDexProxyUrl === 'string' && stored.animeDexProxyUrl.trim()
        ? stored.animeDexProxyUrl.trim()
        : DEFAULT_CONFIG.animeDexProxyUrl,
    useAnimeDexProxy: Boolean(stored.useAnimeDexProxy),
    enableStreamLookup:
      stored.enableStreamLookup !== undefined
        ? Boolean(stored.enableStreamLookup)
        : DEFAULT_CONFIG.enableStreamLookup,
  };
}

export function saveSettings(partial) {
  const current = getSettings();
  const next = {
    anilistEndpoint: normalizeBaseUrl(
      partial.anilistEndpoint ?? current.anilistEndpoint,
      DEFAULT_CONFIG.anilistEndpoint
    ),
    anikotoBaseUrl: normalizeBaseUrl(
      partial.anikotoBaseUrl ?? current.anikotoBaseUrl,
      DEFAULT_CONFIG.anikotoBaseUrl
    ),
    megaplayBaseUrl: normalizeBaseUrl(
      partial.megaplayBaseUrl ?? current.megaplayBaseUrl,
      DEFAULT_CONFIG.megaplayBaseUrl
    ),
    defaultAudioLang: normalizeLang(partial.defaultAudioLang ?? current.defaultAudioLang),
    animeDexBaseUrl: normalizeBaseUrl(
      partial.animeDexBaseUrl ?? current.animeDexBaseUrl,
      DEFAULT_CONFIG.animeDexBaseUrl
    ),
    animeDexProxyUrl:
      typeof partial.animeDexProxyUrl === 'string'
        ? partial.animeDexProxyUrl.trim()
        : current.animeDexProxyUrl,
    useAnimeDexProxy:
      partial.useAnimeDexProxy !== undefined
        ? Boolean(partial.useAnimeDexProxy)
        : current.useAnimeDexProxy,
    enableStreamLookup:
      partial.enableStreamLookup !== undefined
        ? Boolean(partial.enableStreamLookup)
        : current.enableStreamLookup,
  };
  safeWriteJson(SETTINGS_KEY, next);
  return next;
}

export function resetSettings() {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // ignore storage failures
  }
  return getSettings();
}

export function getWatchlist() {
  const items = safeReadJson(WATCHLIST_KEY, []);
  return Array.isArray(items) ? items : [];
}

export function getWatchlistEntry(animeId) {
  const id = Number(animeId);
  return getWatchlist().find((item) => Number(item.id) === id) || null;
}

export function upsertWatchlist(anime, status = 'plan_to_watch') {
  if (!anime || !anime.id) return getWatchlist();
  const validStatus = WATCHLIST_STATUSES.some((s) => s.value === status)
    ? status
    : 'plan_to_watch';

  const list = getWatchlist();
  const id = Number(anime.id);
  const existingIndex = list.findIndex((item) => Number(item.id) === id);

  const compactItem = {
    id,
    idMal: anime.idMal || null,
    title: anime.title || { romaji: 'Untitled', english: '', native: '' },
    coverImage: anime.coverImage || { extraLarge: '', large: '' },
    bannerImage: anime.bannerImage || '',
    format: anime.format || 'TV',
    status: anime.status || 'FINISHED',
    episodes: anime.episodes || null,
    averageScore: anime.averageScore || null,
    genres: Array.isArray(anime.genres) ? anime.genres.slice(0, 4) : [],
    season: anime.season || null,
    seasonYear: anime.seasonYear || anime.startDate?.year || null,
    watchStatus: validStatus,
    updatedAt: Date.now(),
  };

  if (existingIndex >= 0) {
    list[existingIndex] = compactItem;
  } else {
    list.unshift(compactItem);
  }

  safeWriteJson(WATCHLIST_KEY, list);
  return list;
}

export function removeFromWatchlist(animeId) {
  const id = Number(animeId);
  const next = getWatchlist().filter((item) => Number(item.id) !== id);
  safeWriteJson(WATCHLIST_KEY, next);
  return next;
}

export function clearWatchlist() {
  safeWriteJson(WATCHLIST_KEY, []);
  return [];
}

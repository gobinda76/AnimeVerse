/**
 * Central API & endpoint configuration for AnimeVerse.
 *
 * Preserves all existing backend endpoints from the user's previous repos:
 * - AniList GraphQL API (from anime-koto) — primary live discovery, schedule, search, details & recommendations.
 * - AnimeDex Worker API (from Animedex) — optional configurable streaming/episode backend.
 *   Note: The legacy default host (api100.anime-dex.workers.dev) currently returns HTTP 404 / Cloudflare 1042,
 *   and proxy.techzbots1.workers.dev returns HTTP 404. Users can supply a live self-hosted Worker URL
 *   in the Settings panel without editing code.
 */
export const DEFAULT_CONFIG = {
  anilistEndpoint: 'https://graphql.anilist.co',
  animeDexBaseUrl: 'https://api100.anime-dex.workers.dev',
  animeDexProxyUrl: 'https://proxy.techzbots1.workers.dev/?u=',
  useAnimeDexProxy: false,
  enableStreamLookup: false,
  animeDexPaths: {
    home: '/home',
    recent: '/recent/',
    search: '/search/',
    anime: '/anime/',
    episode: '/episode/',
    recommendations: '/recommendations/',
    download: '/download/',
  },
  requestTimeoutMs: 12000,
  cacheTtlMs: 5 * 60 * 1000, // 5 minutes
  scheduleCacheTtlMs: 10 * 60 * 1000, // 10 minutes
};

export const GENRE_LIST = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Mecha',
  'Music',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
];

export const FORMAT_OPTIONS = [
  { value: '', label: 'All Formats' },
  { value: 'TV', label: 'TV Series' },
  { value: 'MOVIE', label: 'Movie' },
  { value: 'OVA', label: 'OVA' },
  { value: 'ONA', label: 'ONA' },
  { value: 'SPECIAL', label: 'Special' },
];

export const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'RELEASING', label: 'Airing Now' },
  { value: 'FINISHED', label: 'Finished' },
  { value: 'NOT_YET_RELEASED', label: 'Upcoming' },
];

export const SORT_OPTIONS = [
  { value: 'TRENDING_DESC', label: 'Trending' },
  { value: 'POPULARITY_DESC', label: 'Most Popular' },
  { value: 'SCORE_DESC', label: 'Highest Rated' },
  { value: 'START_DATE_DESC', label: 'Newest Releases' },
];

export const DAYS_OF_WEEK = [
  { key: 'MONDAY', short: 'Mon', label: 'Monday', jsDay: 1 },
  { key: 'TUESDAY', short: 'Tue', label: 'Tuesday', jsDay: 2 },
  { key: 'WEDNESDAY', short: 'Wed', label: 'Wednesday', jsDay: 3 },
  { key: 'THURSDAY', short: 'Thu', label: 'Thursday', jsDay: 4 },
  { key: 'FRIDAY', short: 'Fri', label: 'Friday', jsDay: 5 },
  { key: 'SATURDAY', short: 'Sat', label: 'Saturday', jsDay: 6 },
  { key: 'SUNDAY', short: 'Sun', label: 'Sunday', jsDay: 0 },
];

export const FALLBACK_HERO_IMG = './assets/hero-fallback.jpg';
export const FALLBACK_POSTER_IMG = './assets/poster-fallback.jpg';

import { FALLBACK_HERO_IMG, FALLBACK_POSTER_IMG } from './config.js';

/**
 * Minimal offline/rate-limit fallback catalog used only when the live AniList GraphQL API
 * cannot be reached. Uses bundled local artwork so zero images ever fail offline.
 */
export const FALLBACK_ANIME_LIST = [
  {
    id: 154587,
    title: {
      english: 'Frieren: Beyond Journey’s End',
      romaji: 'Sousou no Frieren',
      native: '葬送のフリーレン',
    },
    coverImage: { extraLarge: FALLBACK_POSTER_IMG, large: FALLBACK_POSTER_IMG },
    bannerImage: FALLBACK_HERO_IMG,
    episodes: 28,
    duration: 24,
    season: 'FALL',
    seasonYear: 2023,
    startDate: { year: 2023, month: 9, day: 29 },
    format: 'TV',
    status: 'FINISHED',
    source: 'MANGA',
    genres: ['Adventure', 'Drama', 'Fantasy'],
    averageScore: 91,
    popularity: 420000,
    description:
      'After a ten-year quest to defeat the Demon King, elven mage Frieren begins a quiet new journey across the continent to understand mortality and the fleeting bonds she formed with her former companions.',
    studios: { nodes: [{ name: 'MADHOUSE' }] },
    trailer: null,
    nextAiringEpisode: null,
    recommendations: { nodes: [] },
    relations: { edges: [] },
  },
  {
    id: 16498,
    title: {
      english: 'Attack on Titan',
      romaji: 'Shingeki no Kyojin',
      native: '進撃の巨人',
    },
    coverImage: { extraLarge: FALLBACK_POSTER_IMG, large: FALLBACK_POSTER_IMG },
    bannerImage: FALLBACK_HERO_IMG,
    episodes: 25,
    duration: 24,
    season: 'SPRING',
    seasonYear: 2013,
    startDate: { year: 2013, month: 4, day: 7 },
    format: 'TV',
    status: 'FINISHED',
    source: 'MANGA',
    genres: ['Action', 'Drama', 'Fantasy', 'Mystery'],
    averageScore: 84,
    popularity: 850000,
    description:
      'Inside three colossal walls protecting the remnants of humanity from towering Titans, Eren Yeager vows to reclaim the world beyond the gates after tragedy strikes his hometown.',
    studios: { nodes: [{ name: 'WIT Studio' }] },
    trailer: null,
    nextAiringEpisode: null,
    recommendations: { nodes: [] },
    relations: { edges: [] },
  },
  {
    id: 101922,
    title: {
      english: 'Demon Slayer: Kimetsu no Yaiba',
      romaji: 'Kimetsu no Yaiba',
      native: '鬼滅の刃',
    },
    coverImage: { extraLarge: FALLBACK_POSTER_IMG, large: FALLBACK_POSTER_IMG },
    bannerImage: FALLBACK_HERO_IMG,
    episodes: 26,
    duration: 24,
    season: 'SPRING',
    seasonYear: 2019,
    startDate: { year: 2019, month: 4, day: 6 },
    format: 'TV',
    status: 'FINISHED',
    source: 'MANGA',
    genres: ['Action', 'Adventure', 'Drama', 'Fantasy'],
    averageScore: 82,
    popularity: 790000,
    description:
      'Following a brutal attack that leaves his sister Nezuko transformed into a demon, Tanjiro Kamado trains with the Demon Slayer Corps to find a cure and avenge his family.',
    studios: { nodes: [{ name: 'ufotable' }] },
    trailer: null,
    nextAiringEpisode: null,
    recommendations: { nodes: [] },
    relations: { edges: [] },
  },
  {
    id: 21519,
    title: {
      english: 'Your Name.',
      romaji: 'Kimi no Na wa.',
      native: '君の名は。',
    },
    coverImage: { extraLarge: FALLBACK_POSTER_IMG, large: FALLBACK_POSTER_IMG },
    bannerImage: FALLBACK_HERO_IMG,
    episodes: 1,
    duration: 107,
    season: 'SUMMER',
    seasonYear: 2016,
    startDate: { year: 2016, month: 8, day: 26 },
    format: 'MOVIE',
    status: 'FINISHED',
    source: 'ORIGINAL',
    genres: ['Drama', 'Romance', 'Supernatural'],
    averageScore: 85,
    popularity: 640000,
    description:
      'Two teenagers from wildly different worlds mysteriously begin swapping bodies in their dreams, sparking a fragile bond across distance and time as a comet approaches Earth.',
    studios: { nodes: [{ name: 'CoMix Wave Films' }] },
    trailer: null,
    nextAiringEpisode: null,
    recommendations: { nodes: [] },
    relations: { edges: [] },
  },
  {
    id: 113415,
    title: {
      english: 'JUJUTSU KAISEN',
      romaji: 'Jujutsu Kaisen',
      native: '呪術廻戦',
    },
    coverImage: { extraLarge: FALLBACK_POSTER_IMG, large: FALLBACK_POSTER_IMG },
    bannerImage: FALLBACK_HERO_IMG,
    episodes: 24,
    duration: 24,
    season: 'FALL',
    seasonYear: 2020,
    startDate: { year: 2020, month: 10, day: 3 },
    format: 'TV',
    status: 'FINISHED',
    source: 'MANGA',
    genres: ['Action', 'Drama', 'Supernatural'],
    averageScore: 85,
    popularity: 770000,
    description:
      'After swallowing a cursed talisman to save his friends, Yuji Itadori enters Tokyo Jujutsu High to hunt dangerous curses under the guidance of Satoru Gojo.',
    studios: { nodes: [{ name: 'MAPPA' }] },
    trailer: null,
    nextAiringEpisode: null,
    recommendations: { nodes: [] },
    relations: { edges: [] },
  },
  {
    id: 1,
    title: {
      english: 'Cowboy Bebop',
      romaji: 'Cowboy Bebop',
      native: 'カウボーイビバップ',
    },
    coverImage: { extraLarge: FALLBACK_POSTER_IMG, large: FALLBACK_POSTER_IMG },
    bannerImage: FALLBACK_HERO_IMG,
    episodes: 26,
    duration: 24,
    season: 'SPRING',
    seasonYear: 1998,
    startDate: { year: 1998, month: 4, day: 3 },
    format: 'TV',
    status: 'FINISHED',
    source: 'ORIGINAL',
    genres: ['Action', 'Adventure', 'Drama', 'Sci-Fi'],
    averageScore: 86,
    popularity: 420000,
    description:
      'Aboard the drifting spaceship Bebop, a ragtag crew of bounty hunters chases high-stakes criminals across the solar system while confronting echoes of their pasts.',
    studios: { nodes: [{ name: 'Sunrise' }] },
    trailer: null,
    nextAiringEpisode: null,
    recommendations: { nodes: [] },
    relations: { edges: [] },
  },
  {
    id: 9253,
    title: {
      english: 'Steins;Gate',
      romaji: 'Steins;Gate',
      native: 'シュタインズ・ゲート',
    },
    coverImage: { extraLarge: FALLBACK_POSTER_IMG, large: FALLBACK_POSTER_IMG },
    bannerImage: FALLBACK_HERO_IMG,
    episodes: 24,
    duration: 24,
    season: 'SPRING',
    seasonYear: 2011,
    startDate: { year: 2011, month: 4, day: 6 },
    format: 'TV',
    status: 'FINISHED',
    source: 'VISUAL_NOVEL',
    genres: ['Drama', 'Psychological', 'Sci-Fi', 'Thriller'],
    averageScore: 89,
    popularity: 480000,
    description:
      'An eccentric Akihabara lab stumbles upon a device capable of sending text messages to the past, plunging its members into a desperate race against diverging worldlines.',
    studios: { nodes: [{ name: 'White Fox' }] },
    trailer: null,
    nextAiringEpisode: null,
    recommendations: { nodes: [] },
    relations: { edges: [] },
  },
  {
    id: 199,
    title: {
      english: 'Spirited Away',
      romaji: 'Sen to Chihiro no Kamikakushi',
      native: '千と千尋の神隠し',
    },
    coverImage: { extraLarge: FALLBACK_POSTER_IMG, large: FALLBACK_POSTER_IMG },
    bannerImage: FALLBACK_HERO_IMG,
    episodes: 1,
    duration: 125,
    season: 'SUMMER',
    seasonYear: 2001,
    startDate: { year: 2001, month: 7, day: 20 },
    format: 'MOVIE',
    status: 'FINISHED',
    source: 'ORIGINAL',
    genres: ['Adventure', 'Drama', 'Fantasy', 'Supernatural'],
    averageScore: 86,
    popularity: 500000,
    description:
      'Ten-year-old Chihiro wanders into a hidden realm of spirits and gods, taking work inside a sprawling bathhouse to break the curse placed upon her parents.',
    studios: { nodes: [{ name: 'Studio Ghibli' }] },
    trailer: null,
    nextAiringEpisode: null,
    recommendations: { nodes: [] },
    relations: { edges: [] },
  },
];

export function filterFallbackCatalog({
  search = '',
  genre = '',
  format = '',
  status = '',
  sort = 'TRENDING_DESC',
} = {}) {
  const needle = search.trim().toLowerCase();
  let items = FALLBACK_ANIME_LIST.filter((item) => {
    if (needle) {
      const hay = `${item.title.english} ${item.title.romaji} ${item.title.native} ${item.genres.join(' ')}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    if (genre && !item.genres.includes(genre)) return false;
    if (format && item.format !== format) return false;
    if (status && item.status !== status) return false;
    return true;
  });

  if (sort === 'SCORE_DESC') {
    items = [...items].sort((a, b) => (b.averageScore || 0) - (a.averageScore || 0));
  } else if (sort === 'POPULARITY_DESC') {
    items = [...items].sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  } else if (sort === 'START_DATE_DESC') {
    items = [...items].sort((a, b) => (b.seasonYear || 0) - (a.seasonYear || 0));
  }

  return {
    media: items,
    pageInfo: {
      total: items.length,
      currentPage: 1,
      lastPage: 1,
      hasNextPage: false,
    },
    isFallback: true,
  };
}

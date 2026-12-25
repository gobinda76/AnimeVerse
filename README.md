# AnimeVerse

**AnimeVerse** is a responsive anime discovery, airing-schedule, and watchlist web app built with semantic HTML5, Vanilla CSS, and modular ES JavaScript.

## Features

- **Spotlight Hero Carousel**: Full-bleed featured showcase of top trending titles with slide indicators, keyboard/button navigation, pause-on-hover, and quick Watchlist actions.
- **Live Weekly Airing Schedule (Mon–Sun)**: Powered by AniList's `airingSchedules` query and converted automatically into the viewer's local timezone with episode numbers and air times.
- **Explore Catalog & Live Search**: Debounced search (`/` shortcut), genre chips, format/status filters, sorting, and pagination with `AbortController` request cancellation.
- **In-Page Anime Details Drawer (`#anime/:id`)**: Deep-linkable modal with banner, poster, native Japanese title, synopsis, studio/metadata grid, YouTube trailer embed tab, recommendations, Watchlist status selector, and optional episode/server tab.
- **Personal Watchlist (`localStorage`)**: Save titles as *Watching*, *Plan to Watch*, or *Completed* with live header badge updates.
- **API & Server Settings + Health Diagnostics**: Inspect and test the live AniList GraphQL endpoint and optionally configure a live AnimeDex Worker backend + CORS proxy URL without modifying source code.
- **Graceful Offline / Rate-Limit Fallback**: Falls back to a minimal local catalog with bundled artwork if the live API cannot be reached.

## Existing Backend Endpoints & Fixes Applied

This rebuild preserves the API endpoints from the previous `anime-koto` and `Animedex` repositories while resolving their design and runtime errors:

| Issue Found Previously | Fix in AnimeVerse |
| --- | --- |
| Broken asset paths (`./css/index.css`, `./js/index.js`, `./static/header.png`, `./static/loading*.gif`) in `Animedex` | Clean directory layout (`css/`, `js/`, `assets/`) with bundled local fallback art and inline SVG icons/favicon |
| Legacy `api100.anime-dex.workers.dev` returns `HTTP 404` (Cloudflare error `1042`) and `proxy.techzbots1.workers.dev` returns `HTTP 404` | AniList GraphQL (`https://graphql.anilist.co`) powers live discovery; all AnimeDex endpoints (`/home`, `/recent/`, `/search/`, `/anime/`, `/episode/`, `/recommendations/`, `/download/`) remain preserved and configurable inside **Settings** |
| Browser-forbidden `referer` header on `fetch()` calls in `Animedex` | Removed forbidden header and added timeouts, HTTP status checks, and clean retry handling |
| `anime-koto` schedule tabs ignored the selected weekday | Replaced with real day-by-day AniList `airingSchedules(airingAt_greater, airingAt_lesser)` queries |
| Unescaped `innerHTML` & Blob-URL popup details window (XSS & popup-blocker issues) | XSS-safe escaping/DOM sanitization, validated URLs/trailer IDs, and an in-page hash-routed Details modal |
| No rate-limit handling, caching, or stale-search cancellation | Added TTL in-memory cache, `AbortController` cancellation, HTTP 429 messages, and fallback banner |

## Project Structure

```text
AnimeVerse/
├── index.html          # Semantic HTML shell, SEO tags, views & modals
├── favicon.svg         # Vector brand icon
├── assets/
│   ├── hero-fallback.jpg
│   └── poster-fallback.jpg
├── css/
│   ├── tokens.css      # Color, typography, spacing & motion tokens
│   ├── main.css        # Layout, header, hero, card grids, schedule, footer
│   └── components.css  # Modals, details drawer, settings, skeletons, responsive rules
└── js/
    ├── config.js       # Central API config (AniList + AnimeDex endpoints)
    ├── storage.js      # Safe localStorage Watchlist & settings persistence
    ├── fallback.js     # Bundled offline/rate-limit fallback dataset
    ├── api.js          # AniList GraphQL client + configurable AnimeDex adapter
    ├── ui.js           # Safe DOM helpers, cards, skeletons, icons, toasts
    └── app.js          # Hash router, carousel, filters, modal & settings controller
```

## Running Locally

Because AnimeVerse uses ES modules (`<script type="module">`), serve it over HTTP rather than opening `index.html` via `file://`:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

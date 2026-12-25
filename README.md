# AnimeVerse

**AnimeVerse** is a responsive anime discovery, streaming, airing-schedule, and watchlist web app built with semantic HTML5, Vanilla CSS, and modular ES JavaScript.

Live site: **https://gobindasardar702.github.io/AnimeVerse/**

## Features

- **Spotlight Hero Carousel**: Full-bleed featured showcase of top trending titles with **Watch Now**, **Details**, and **Watchlist** actions.
- **Built-in Episode Streaming Player (`Watch Episodes` tab)**:
  - Embedded 16:9 responsive player powered by **MegaPlay** (`/stream/mal/{malId}/{ep}/{lang}` and `/stream/ani/{aniId}/{ep}/{lang}`) with `referrerpolicy="origin"` so playback works directly on GitHub Pages.
  - Optional **Anikoto S-2** resolver (`https://anikotoapi.site/recent-anime` & `/series/{id}`) when a CORS-enabled proxy URL is configured in Settings.
  - **Sub / Dub** segmented toggle (saved automatically), **Prev / Next** episode buttons, **Server switcher**, active *Playing* indicator, and **50-episode range selector** for long-running shows.
- **Live Weekly Airing Schedule (Mon–Sun)**: Powered by AniList's `airingSchedules` query and converted automatically into the viewer's local timezone.
- **Explore Catalog & Live Search**: Debounced search (`/` shortcut), genre chips, format/status filters, sorting, and pagination with `AbortController` cancellation.
- **In-Page Anime Details Modal (`#anime/:id`)**: Deep-linkable view with synopsis, studio/metadata grid, `idMal` support, official YouTube trailer tab, recommendations, and Watchlist status selector.
- **Personal Watchlist (`localStorage`)**: Track *Watching*, *Plan to Watch*, and *Completed* titles locally.
- **API & Streaming Settings + Health Diagnostics**: Test AniList, MegaPlay, and optional legacy AnimeDex endpoints directly from the UI.
- **Automatic Fallbacks**: Uses **Jikan v4** (`https://api.jikan.moe/v4/anime/{id}`) when AniList details fail, plus a bundled local fallback catalog if offline.

## Streaming API Notes

- **`https://megaplay.buzz`** returns `HTTP 200` and plays inside an `<iframe>` when `referrerpolicy="origin"` is set (no-referrer requests return HTTP 410).
- **`https://anikotoapi.site`** exposes `/recent-anime` and `/series/{id}` (its old `/search` endpoint returns `HTTP 404`) and does **not** send browser CORS headers; enable a CORS proxy in **Settings** to resolve `s-2` embeds from the browser.

## Running Locally

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

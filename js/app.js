import {
  DAYS_OF_WEEK,
  FALLBACK_HERO_IMG,
  FALLBACK_POSTER_IMG,
  FORMAT_OPTIONS,
  GENRE_LIST,
  SORT_OPTIONS,
  STATUS_OPTIONS,
} from './config.js';
import {
  clearApiCache,
  fetchAnimeDetails,
  fetchAnimeDexEpisodeStream,
  fetchCatalog,
  fetchHomeSections,
  fetchScheduleForDay,
  searchAnimeDexEpisodes,
  testAniListHealth,
  testAnimeDexHealth,
} from './api.js';
import {
  WATCHLIST_STATUSES,
  clearWatchlist,
  getSettings,
  getWatchlist,
  getWatchlistEntry,
  removeFromWatchlist,
  resetSettings,
  saveSettings,
  upsertWatchlist,
} from './storage.js';
import {
  ICONS,
  attachImgFallback,
  createAnimeCard,
  createScheduleCard,
  escapeHtml,
  formatCountdown,
  formatMediaStatus,
  formatScore,
  formatSeason,
  formatSource,
  getBannerUrl,
  getDisplayTitle,
  getPosterUrl,
  renderCardSkeletons,
  renderEmptyState,
  renderScheduleSkeletons,
  sanitizeUrl,
  showToast,
  stripHtml,
} from './ui.js';

function getTodayKey() {
  const jsDay = new Date().getDay();
  return DAYS_OF_WEEK.find((d) => d.jsDay === jsDay)?.key || 'MONDAY';
}

const state = {
  route: 'home',
  previousHash: '#home',
  heroItems: [],
  heroIndex: 0,
  heroTimer: null,
  heroPaused: false,
  selectedDay: getTodayKey(),
  scheduleAbort: null,
  catalogAbort: null,
  detailsAbort: null,
  catalog: {
    search: '',
    genre: '',
    format: '',
    status: '',
    sort: 'TRENDING_DESC',
    page: 1,
    hasNextPage: false,
    items: [],
  },
  watchlistFilter: 'all',
  activeDetailsAnime: null,
  activeDetailsTab: 'overview',
  homeLoaded: false,
};

const el = {
  header: document.getElementById('site-header'),
  mobileMenuBtn: document.getElementById('mobile-menu-btn'),
  mobileDrawer: document.getElementById('mobile-nav-drawer'),
  headerSearchForm: document.getElementById('header-search-form'),
  headerSearchInput: document.getElementById('header-search-input'),
  watchlistCount: document.getElementById('watchlist-count'),
  statusBanner: document.getElementById('status-banner'),
  statusBannerText: document.getElementById('status-banner-text'),
  statusRetryBtn: document.getElementById('status-retry-btn'),

  // Home
  heroSection: document.getElementById('hero-section'),
  heroTrack: document.getElementById('hero-track'),
  heroControls: document.getElementById('hero-controls'),
  heroDots: document.getElementById('hero-dots'),
  heroPrevBtn: document.getElementById('hero-prev-btn'),
  heroNextBtn: document.getElementById('hero-next-btn'),
  homeTrendingGrid: document.getElementById('home-trending-grid'),
  homeSeasonalGrid: document.getElementById('home-seasonal-grid'),
  homeTopGrid: document.getElementById('home-top-grid'),
  seasonalSubtitle: document.getElementById('seasonal-subtitle'),
  homeScheduleTabs: document.getElementById('home-schedule-tabs'),
  homeScheduleGrid: document.getElementById('home-schedule-grid'),
  scheduleTzLabel: document.getElementById('schedule-timezone-label'),

  // Explore
  exploreSearchInput: document.getElementById('explore-search-input'),
  filterFormat: document.getElementById('filter-format'),
  filterStatus: document.getElementById('filter-status'),
  filterSort: document.getElementById('filter-sort'),
  resetFiltersBtn: document.getElementById('reset-filters-btn'),
  exploreGenreChips: document.getElementById('explore-genre-chips'),
  exploreResultsCount: document.getElementById('explore-results-count'),
  exploreGrid: document.getElementById('explore-grid'),
  exploreLoadMoreWrap: document.getElementById('explore-load-more-wrap'),
  exploreLoadMoreBtn: document.getElementById('explore-load-more-btn'),

  // Schedule
  fullScheduleTz: document.getElementById('full-schedule-tz'),
  fullScheduleTabs: document.getElementById('full-schedule-tabs'),
  fullScheduleGrid: document.getElementById('full-schedule-grid'),

  // Watchlist
  watchlistStatusTabs: document.getElementById('watchlist-status-tabs'),
  watchlistGrid: document.getElementById('watchlist-grid'),
  clearWatchlistBtn: document.getElementById('clear-watchlist-btn'),

  // Modals
  detailsModal: document.getElementById('details-modal'),
  detailsModalPanel: document.getElementById('details-modal-panel'),
  detailsCloseBtn: document.getElementById('details-close-btn'),
  detailsContent: document.getElementById('details-content'),

  settingsModal: document.getElementById('settings-modal'),
  settingsCloseBtn: document.getElementById('settings-close-btn'),
  openSettingsBtn: document.getElementById('open-settings-btn'),
  footerSettingsBtn: document.getElementById('footer-settings-btn'),
  footerClearCacheBtn: document.getElementById('footer-clear-cache-btn'),
  settingsForm: document.getElementById('settings-form'),
  cfgAnilist: document.getElementById('cfg-anilist'),
  cfgAnimedex: document.getElementById('cfg-animedex'),
  cfgProxy: document.getElementById('cfg-proxy'),
  cfgUseProxy: document.getElementById('cfg-use-proxy'),
  cfgEnableStream: document.getElementById('cfg-enable-stream'),
  healthAnilist: document.getElementById('health-anilist'),
  healthAnimedex: document.getElementById('health-animedex'),
  testAnilistBtn: document.getElementById('test-anilist-btn'),
  testAnimedexBtn: document.getElementById('test-animedex-btn'),
  resetSettingsBtn: document.getElementById('reset-settings-btn'),
};

function updateStatusBanner(isFallback, message = '') {
  if (!isFallback) {
    el.statusBanner.hidden = true;
    return;
  }
  el.statusBannerText.textContent =
    message
      ? `Showing cached catalog — ${message}`
      : 'Live API unavailable. Showing cached catalog.';
  el.statusBanner.hidden = false;
}

function updateWatchlistBadge() {
  const count = getWatchlist().length;
  el.watchlistCount.textContent = String(count);
  el.watchlistCount.hidden = count === 0;
  el.clearWatchlistBtn.hidden = count === 0;
}

/* =====================================================================
 * Navigation & Hash Router
 * ===================================================================== */

function parseHash() {
  const raw = window.location.hash.replace(/^#/, '') || 'home';
  const [pathPart, queryPart] = raw.split('?');
  const params = new URLSearchParams(queryPart || '');
  return { pathPart, params };
}

function setActiveNav(route) {
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const active = link.dataset.nav === route;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  document.querySelectorAll('[data-view]').forEach((view) => {
    const isMatch = view.dataset.view === route;
    view.hidden = !isMatch;
    view.classList.toggle('active', isMatch);
  });
}

function handleRouteChange() {
  const { pathPart, params } = parseHash();

  if (pathPart.startsWith('anime/')) {
    const animeId = Number(pathPart.slice(6));
    if (Number.isFinite(animeId) && animeId > 0) {
      if (!state.homeLoaded) loadHome();
      openDetailsModal(animeId, null, { skipHash: true });
      return;
    }
  }

  closeDetailsModal({ skipHash: true });

  const validRoutes = ['home', 'explore', 'schedule', 'watchlist'];
  const route = validRoutes.includes(pathPart) ? pathPart : 'home';
  state.route = route;
  state.previousHash = window.location.hash || `#${route}`;
  setActiveNav(route);
  closeMobileDrawer();

  if (route === 'home') {
    if (!state.homeLoaded) loadHome();
  } else if (route === 'explore') {
    const q = params.get('q');
    const genre = params.get('genre');
    const sort = params.get('sort');
    const status = params.get('status');
    const format = params.get('format');
    if (q !== null) {
      state.catalog.search = q;
      el.exploreSearchInput.value = q;
      el.headerSearchInput.value = q;
    }
    if (genre !== null) state.catalog.genre = genre;
    if (sort !== null) {
      state.catalog.sort = sort;
      el.filterSort.value = sort;
    }
    if (status !== null) {
      state.catalog.status = status;
      el.filterStatus.value = status;
    }
    if (format !== null) {
      state.catalog.format = format;
      el.filterFormat.value = format;
    }
    syncGenreChipStates();
    loadExploreCatalog(true);
  } else if (route === 'schedule') {
    renderDayTabs(el.fullScheduleTabs);
    loadSchedule(state.selectedDay);
  } else if (route === 'watchlist') {
    renderWatchlistView();
  }

  window.scrollTo({ top: 0, behavior: 'auto' });
}

function closeMobileDrawer() {
  el.mobileDrawer.hidden = true;
  el.mobileMenuBtn.setAttribute('aria-expanded', 'false');
}

/* =====================================================================
 * Spotlight Hero Carousel
 * ===================================================================== */

function renderHeroSlides(items) {
  state.heroItems = items.slice(0, 5);
  state.heroIndex = 0;

  if (!state.heroItems.length) {
    el.heroControls.hidden = true;
    return;
  }

  el.heroTrack.innerHTML = '';
  el.heroDots.innerHTML = '';

  state.heroItems.forEach((anime, idx) => {
    const slide = document.createElement('div');
    slide.className = `hero-slide ${idx === 0 ? 'active' : ''}`;
    slide.dataset.slideIndex = String(idx);

    const title = getDisplayTitle(anime);
    const banner = getBannerUrl(anime);
    const synopsis = stripHtml(anime.description);
    const score = formatScore(anime.averageScore);
    const saved = Boolean(getWatchlistEntry(anime.id));
    const headingTag = idx === 0 ? 'h1' : 'h2';

    const metaBits = [
      `<span class="hero-meta-item">${escapeHtml(anime.format || 'TV')}</span>`,
      `<span class="hero-meta-item">${escapeHtml(formatSeason(anime))}</span>`,
    ];
    if (score !== 'N/A') {
      metaBits.push(`<span class="hero-meta-item hero-score">${ICONS.star}${escapeHtml(score)}</span>`);
    }
    if (anime.genres?.length) {
      metaBits.push(
        `<span class="hero-meta-item">${escapeHtml(anime.genres.slice(0, 3).join(' · '))}</span>`
      );
    }

    slide.innerHTML = `
      <img class="hero-bg-img" src="${escapeHtml(banner)}" alt="" aria-hidden="true" />
      <div class="hero-scrim" aria-hidden="true"></div>
      <div class="container hero-content">
        <div class="hero-content-inner">
          <p class="hero-eyebrow">Spotlight #${idx + 1} · ${escapeHtml(formatMediaStatus(anime.status))}</p>
          <${headingTag} class="hero-title">${escapeHtml(title)}</${headingTag}>
          <div class="hero-meta">${metaBits.join('')}</div>
          <p class="hero-synopsis">${escapeHtml(synopsis)}</p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" data-hero-details="${anime.id}">
              ${ICONS.play}
              <span>Explore Details</span>
            </button>
            <button type="button" class="btn btn-secondary" data-hero-save="${anime.id}">
              ${saved ? ICONS.bookmarkFill : ICONS.bookmark}
              <span>${saved ? 'In Watchlist' : 'Add to Watchlist'}</span>
            </button>
          </div>
        </div>
      </div>
    `;

    attachImgFallback(slide.querySelector('img'), FALLBACK_HERO_IMG);
    slide.querySelector('[data-hero-details]').addEventListener('click', () => {
      openDetailsModal(anime.id, anime);
    });
    const saveBtn = slide.querySelector('[data-hero-save]');
    saveBtn.addEventListener('click', () => {
      const existing = getWatchlistEntry(anime.id);
      if (existing) {
        removeFromWatchlist(anime.id);
        saveBtn.innerHTML = `${ICONS.bookmark}<span>Add to Watchlist</span>`;
        showToast(`Removed "${title}" from watchlist`);
      } else {
        upsertWatchlist(anime, 'plan_to_watch');
        saveBtn.innerHTML = `${ICONS.bookmarkFill}<span>In Watchlist</span>`;
        showToast(`Saved "${title}" to watchlist`, 'success');
      }
      updateWatchlistBadge();
    });

    el.heroTrack.appendChild(slide);

    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `hero-dot ${idx === 0 ? 'active' : ''}`;
    dot.setAttribute('role', 'tab');
    dot.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
    dot.setAttribute('aria-label', `Show spotlight ${idx + 1}: ${title}`);
    dot.addEventListener('click', () => goToHeroSlide(idx));
    el.heroDots.appendChild(dot);
  });

  el.heroControls.hidden = state.heroItems.length <= 1;
  startHeroAutoplay();
}

function goToHeroSlide(index) {
  const count = state.heroItems.length;
  if (count === 0) return;
  state.heroIndex = ((index % count) + count) % count;

  el.heroTrack.querySelectorAll('.hero-slide').forEach((slide, i) => {
    slide.classList.toggle('active', i === state.heroIndex);
  });
  el.heroDots.querySelectorAll('.hero-dot').forEach((dot, i) => {
    const active = i === state.heroIndex;
    dot.classList.toggle('active', active);
    dot.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

function startHeroAutoplay() {
  stopHeroAutoplay();
  if (state.heroItems.length <= 1) return;
  state.heroTimer = setInterval(() => {
    if (!state.heroPaused && state.route === 'home' && el.detailsModal.hidden) {
      goToHeroSlide(state.heroIndex + 1);
    }
  }, 6500);
}

function stopHeroAutoplay() {
  if (state.heroTimer) {
    clearInterval(state.heroTimer);
    state.heroTimer = null;
  }
}

/* =====================================================================
 * Home & Schedule Views
 * ===================================================================== */

function renderDayTabs(container) {
  container.innerHTML = '';
  DAYS_OF_WEEK.forEach((day) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = day.key === state.selectedDay;
    btn.className = `tab-btn ${isActive ? 'active' : ''}`;
    btn.dataset.dayKey = day.key;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    btn.textContent = container === el.fullScheduleTabs ? day.label : day.short;
    btn.addEventListener('click', () => {
      state.selectedDay = day.key;
      syncAllDayTabs();
      loadSchedule(day.key);
    });
    container.appendChild(btn);
  });
}

function syncAllDayTabs() {
  document.querySelectorAll('[data-day-key]').forEach((btn) => {
    const active = btn.dataset.dayKey === state.selectedDay;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

function populateAnimeGrid(container, items) {
  container.innerHTML = '';
  if (!items || !items.length) {
    renderEmptyState(container, 'No anime found', 'Try adjusting your filters or refreshing the catalog.');
    return;
  }
  const frag = document.createDocumentFragment();
  items.forEach((anime) => {
    frag.appendChild(createAnimeCard(anime, openDetailsModal));
  });
  container.appendChild(frag);
}

async function loadHome() {
  renderCardSkeletons(el.homeTrendingGrid, 6);
  renderCardSkeletons(el.homeSeasonalGrid, 6);
  renderCardSkeletons(el.homeTopGrid, 6);
  renderDayTabs(el.homeScheduleTabs);

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time';
  el.scheduleTzLabel.textContent = `Real-time weekly broadcasts shown in ${tz}`;
  el.fullScheduleTz.textContent = `Day-by-day broadcast schedule converted to ${tz}.`;

  const result = await fetchHomeSections();
  state.homeLoaded = true;
  updateStatusBanner(result.isFallback, result.errorMessage);

  el.seasonalSubtitle.textContent = `Standout simulcasts and premieres for ${result.seasonLabel}`;
  renderHeroSlides(result.trending.slice(0, 5));
  populateAnimeGrid(el.homeTrendingGrid, result.trending.slice(0, 12));
  populateAnimeGrid(el.homeSeasonalGrid, result.seasonal.slice(0, 12));
  populateAnimeGrid(el.homeTopGrid, result.topRated.slice(0, 12));

  loadSchedule(state.selectedDay);
}

async function loadSchedule(dayKey) {
  if (state.scheduleAbort) state.scheduleAbort.abort();
  state.scheduleAbort = new AbortController();

  const targets = [el.homeScheduleGrid, el.fullScheduleGrid];
  targets.forEach((grid) => renderScheduleSkeletons(grid, grid === el.homeScheduleGrid ? 6 : 9));

  try {
    const result = await fetchScheduleForDay(dayKey, state.scheduleAbort.signal);
    if (result.isFallback) updateStatusBanner(true, result.errorMessage);

    targets.forEach((grid) => {
      grid.innerHTML = '';
      if (!result.entries.length) {
        renderEmptyState(
          grid,
          'Quiet broadcast day',
          `No simulcast episodes are scheduled for ${dayKey.toLowerCase()} in this window.`
        );
        return;
      }
      const limit = grid === el.homeScheduleGrid ? 9 : result.entries.length;
      const frag = document.createDocumentFragment();
      result.entries.slice(0, limit).forEach((entry) => {
        frag.appendChild(createScheduleCard(entry, openDetailsModal));
      });
      grid.appendChild(frag);
    });
  } catch (err) {
    if (err.name === 'AbortError') return;
    targets.forEach((grid) => {
      renderEmptyState(grid, 'Schedule unavailable', err.message || 'Could not load airing schedule.', 'Retry', () => loadSchedule(dayKey));
    });
  }
}

/* =====================================================================
 * Explore / Catalog View
 * ===================================================================== */

function populateSelect(selectEl, options) {
  selectEl.innerHTML = '';
  options.forEach((opt) => {
    const option = document.createElement('option');
    option.value = opt.value;
    option.textContent = opt.label;
    selectEl.appendChild(option);
  });
}

function renderGenreChips() {
  el.exploreGenreChips.innerHTML = '';
  const makeChip = (label, value) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `genre-chip ${state.catalog.genre === value ? 'active' : ''}`;
    btn.dataset.genre = value;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      state.catalog.genre = state.catalog.genre === value ? '' : value;
      syncGenreChipStates();
      loadExploreCatalog(true);
    });
    return btn;
  };
  el.exploreGenreChips.appendChild(makeChip('All Genres', ''));
  GENRE_LIST.forEach((g) => el.exploreGenreChips.appendChild(makeChip(g, g)));
}

function syncGenreChipStates() {
  el.exploreGenreChips.querySelectorAll('.genre-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.genre === state.catalog.genre);
  });
}

async function loadExploreCatalog(reset = true) {
  if (state.catalogAbort) state.catalogAbort.abort();
  state.catalogAbort = new AbortController();

  if (reset) {
    state.catalog.page = 1;
    state.catalog.items = [];
    renderCardSkeletons(el.exploreGrid, 12);
    el.exploreLoadMoreWrap.hidden = true;
    el.exploreResultsCount.textContent = 'Searching catalog...';
  } else {
    el.exploreLoadMoreBtn.disabled = true;
    el.exploreLoadMoreBtn.textContent = 'Loading...';
  }

  try {
    const res = await fetchCatalog({
      search: state.catalog.search,
      genre: state.catalog.genre,
      format: state.catalog.format,
      status: state.catalog.status,
      sort: state.catalog.sort,
      page: state.catalog.page,
      perPage: 18,
      signal: state.catalogAbort.signal,
    });

    if (res.isFallback) updateStatusBanner(true, res.errorMessage);
    state.catalog.hasNextPage = Boolean(res.pageInfo?.hasNextPage);
    state.catalog.items = reset ? res.media : [...state.catalog.items, ...res.media];

    if (!state.catalog.items.length) {
      el.exploreResultsCount.textContent = '0 matching titles';
      renderEmptyState(
        el.exploreGrid,
        'No anime matched your filters',
        'Try broadening your search terms or clearing active genre filters.',
        'Reset Filters',
        resetExploreFilters
      );
    } else {
      const total = res.pageInfo?.total || state.catalog.items.length;
      const prefix = state.catalog.search ? `Results for "${state.catalog.search}" — ` : '';
      el.exploreResultsCount.textContent = `${prefix}Showing ${state.catalog.items.length} of ${total.toLocaleString()} titles`;
      populateAnimeGrid(el.exploreGrid, state.catalog.items);
    }

    el.exploreLoadMoreWrap.hidden = !state.catalog.hasNextPage;
  } catch (err) {
    if (err.name === 'AbortError') return;
    el.exploreResultsCount.textContent = 'Search error';
    renderEmptyState(
      el.exploreGrid,
      'Could not load catalog',
      err.message || 'An unexpected error occurred.',
      'Retry',
      () => loadExploreCatalog(true)
    );
  } finally {
    el.exploreLoadMoreBtn.disabled = false;
    el.exploreLoadMoreBtn.textContent = 'Load More Titles';
  }
}

function resetExploreFilters() {
  state.catalog.search = '';
  state.catalog.genre = '';
  state.catalog.format = '';
  state.catalog.status = '';
  state.catalog.sort = 'TRENDING_DESC';
  el.exploreSearchInput.value = '';
  el.headerSearchInput.value = '';
  el.filterFormat.value = '';
  el.filterStatus.value = '';
  el.filterSort.value = 'TRENDING_DESC';
  syncGenreChipStates();
  loadExploreCatalog(true);
}

/* =====================================================================
 * Watchlist View
 * ===================================================================== */

function renderWatchlistView() {
  const all = getWatchlist();
  const filtered =
    state.watchlistFilter === 'all'
      ? all
      : all.filter((item) => item.watchStatus === state.watchlistFilter);

  updateWatchlistBadge();
  el.watchlistGrid.innerHTML = '';

  if (!filtered.length) {
    renderEmptyState(
      el.watchlistGrid,
      state.watchlistFilter === 'all' ? 'Your watchlist is empty' : 'Nothing in this shelf yet',
      'Save anime from the spotlight, schedule, or catalog to keep track of what you want to watch.',
      'Explore Anime',
      () => {
        window.location.hash = '#explore';
      }
    );
    return;
  }

  const frag = document.createDocumentFragment();
  filtered.forEach((item) => {
    frag.appendChild(
      createAnimeCard(item, openDetailsModal, {
        showWatchBadge: state.watchlistFilter === 'all',
        watchStatus: item.watchStatus,
      })
    );
  });
  el.watchlistGrid.appendChild(frag);
}

/* =====================================================================
 * Anime Details Modal
 * ===================================================================== */

async function openDetailsModal(animeId, previewData = null, options = {}) {
  const { skipHash = false } = options;
  if (state.detailsAbort) state.detailsAbort.abort();
  state.detailsAbort = new AbortController();

  if (!skipHash && !window.location.hash.startsWith('#anime/')) {
    state.previousHash = window.location.hash || `#${state.route}`;
    history.pushState(null, '', `#anime/${animeId}`);
  }

  state.activeDetailsTab = 'overview';
  el.detailsModal.hidden = false;
  document.body.style.overflow = 'hidden';

  if (previewData) {
    state.activeDetailsAnime = previewData;
    renderDetailsContent(previewData, true);
  } else {
    el.detailsContent.innerHTML = `
      <div style="padding: 4rem 2rem; text-align: center; color: var(--text-secondary);">
        Loading anime details...
      </div>
    `;
  }

  try {
    const res = await fetchAnimeDetails(animeId, state.detailsAbort.signal);
    state.activeDetailsAnime = res.media;
    renderDetailsContent(res.media, false);
  } catch (err) {
    if (err.name === 'AbortError') return;
    if (!previewData) {
      el.detailsContent.innerHTML = '';
      const box = document.createElement('div');
      box.style.padding = '3rem 2rem';
      renderEmptyState(box, 'Unable to load details', err.message, 'Close', () => closeDetailsModal());
      el.detailsContent.appendChild(box);
    }
  }
}

function closeDetailsModal(options = {}) {
  const { skipHash = false } = options;
  if (el.detailsModal.hidden) return;
  if (state.detailsAbort) state.detailsAbort.abort();
  el.detailsModal.hidden = true;
  document.body.style.overflow = '';
  // Stop any playing trailer iframe
  el.detailsContent.innerHTML = '';

  if (!skipHash && window.location.hash.startsWith('#anime/')) {
    history.pushState(null, '', state.previousHash || '#home');
  }
}

function renderDetailsContent(anime, isPartial) {
  const title = getDisplayTitle(anime);
  const nativeTitle = anime.title?.native || '';
  const banner = getBannerUrl(anime);
  const poster = getPosterUrl(anime);
  const score = formatScore(anime.averageScore);
  const saved = getWatchlistEntry(anime.id);
  const studio = anime.studios?.nodes?.[0]?.name || 'TBA';
  const duration = anime.duration ? `${anime.duration} min` : 'TBA';
  const episodesText = anime.episodes
    ? `${anime.episodes} Episodes`
    : anime.nextAiringEpisode
    ? `${anime.nextAiringEpisode.episode - 1}+ Airing`
    : 'TBA';

  const nextAir = anime.nextAiringEpisode
    ? `<span class="detail-pill detail-pill-accent">EP ${anime.nextAiringEpisode.episode} in ${escapeHtml(formatCountdown(anime.nextAiringEpisode.timeUntilAiring))}</span>`
    : '';

  const hasTrailer =
    anime.trailer?.site === 'youtube' && /^[A-Za-z0-9_-]{6,20}$/.test(anime.trailer?.id || '');

  const statusSelectOptions = WATCHLIST_STATUSES.map(
    (s) =>
      `<option value="${s.value}" ${saved?.watchStatus === s.value ? 'selected' : ''}>${s.label}</option>`
  ).join('');

  el.detailsContent.innerHTML = `
    <div class="details-hero">
      <img src="${escapeHtml(banner)}" alt="" aria-hidden="true" />
    </div>
    <div class="details-body">
      <div class="details-header-grid">
        <img class="details-poster" src="${escapeHtml(poster)}" alt="${escapeHtml(title)}" />
        <div class="details-title-wrap">
          <h2 class="details-title" id="details-title">${escapeHtml(title)}</h2>
          ${nativeTitle ? `<p class="details-native">${escapeHtml(nativeTitle)}</p>` : ''}
          <div class="details-badges">
            ${score !== 'N/A' ? `<span class="detail-pill detail-pill-gold">${ICONS.star} ${escapeHtml(score)} / 10</span>` : ''}
            <span class="detail-pill">${escapeHtml(anime.format || 'TV')}</span>
            <span class="detail-pill">${escapeHtml(formatMediaStatus(anime.status))}</span>
            ${nextAir}
          </div>
          <div class="details-actions">
            <button type="button" class="btn ${saved ? 'btn-secondary' : 'btn-primary'} btn-sm" id="details-save-btn">
              ${saved ? ICONS.bookmarkFill : ICONS.bookmark}
              <span>${saved ? 'Remove from Watchlist' : 'Add to Watchlist'}</span>
            </button>
            ${
              saved
                ? `<select class="watch-status-select" id="details-watch-status" aria-label="Watchlist status">${statusSelectOptions}</select>`
                : ''
            }
            ${
              hasTrailer
                ? `<button type="button" class="btn btn-secondary btn-sm" id="details-trailer-jump">${ICONS.play}<span>Watch Trailer</span></button>`
                : ''
            }
            ${
              anime.siteUrl && sanitizeUrl(anime.siteUrl)
                ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(sanitizeUrl(anime.siteUrl))}" target="_blank" rel="noopener noreferrer">AniList ${ICONS.external}</a>`
                : ''
            }
          </div>
        </div>
      </div>

      <div class="details-tabs" role="tablist">
        <button type="button" class="details-tab-btn ${state.activeDetailsTab === 'overview' ? 'active' : ''}" data-dtab="overview">Overview</button>
        <button type="button" class="details-tab-btn ${state.activeDetailsTab === 'episodes' ? 'active' : ''}" data-dtab="episodes">Episodes &amp; Servers</button>
        ${hasTrailer ? `<button type="button" class="details-tab-btn ${state.activeDetailsTab === 'trailer' ? 'active' : ''}" data-dtab="trailer">Trailer</button>` : ''}
      </div>

      <div id="details-tab-panel"></div>
    </div>
  `;

  el.detailsContent.querySelectorAll('.details-hero img, .details-poster').forEach((img, i) => {
    attachImgFallback(img, i === 0 ? FALLBACK_HERO_IMG : FALLBACK_POSTER_IMG);
  });

  // Watchlist button
  el.detailsContent.querySelector('#details-save-btn').addEventListener('click', () => {
    const existing = getWatchlistEntry(anime.id);
    if (existing) {
      removeFromWatchlist(anime.id);
      showToast(`Removed "${title}" from watchlist`);
    } else {
      upsertWatchlist(anime, 'plan_to_watch');
      showToast(`Added "${title}" to watchlist`, 'success');
    }
    updateWatchlistBadge();
    if (state.route === 'watchlist') renderWatchlistView();
    renderDetailsContent(anime, isPartial);
  });

  const statusSel = el.detailsContent.querySelector('#details-watch-status');
  if (statusSel) {
    statusSel.addEventListener('change', (e) => {
      upsertWatchlist(anime, e.target.value);
      showToast('Updated watchlist status', 'success');
      if (state.route === 'watchlist') renderWatchlistView();
    });
  }

  const trailerJump = el.detailsContent.querySelector('#details-trailer-jump');
  if (trailerJump) {
    trailerJump.addEventListener('click', () => {
      state.activeDetailsTab = 'trailer';
      syncDetailsTabs();
      renderDetailsTabPanel(anime, isPartial);
    });
  }

  el.detailsContent.querySelectorAll('[data-dtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeDetailsTab = btn.dataset.dtab;
      syncDetailsTabs();
      renderDetailsTabPanel(anime, isPartial);
    });
  });

  renderDetailsTabPanel(anime, isPartial);
}

function syncDetailsTabs() {
  el.detailsContent.querySelectorAll('[data-dtab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.dtab === state.activeDetailsTab);
  });
}

function renderDetailsTabPanel(anime, isPartial) {
  const panel = el.detailsContent.querySelector('#details-tab-panel');
  if (!panel) return;
  panel.innerHTML = '';

  if (state.activeDetailsTab === 'trailer') {
    const trailerId = anime.trailer?.id;
    if (anime.trailer?.site === 'youtube' && /^[A-Za-z0-9_-]{6,20}$/.test(trailerId || '')) {
      const wrap = document.createElement('div');
      wrap.className = 'trailer-wrap';
      wrap.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailerId)}?rel=0" title="${escapeHtml(getDisplayTitle(anime))} trailer" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
      panel.appendChild(wrap);
    } else {
      renderEmptyState(panel, 'No trailer available', 'This title does not list an official YouTube trailer on AniList.');
    }
    return;
  }

  if (state.activeDetailsTab === 'episodes') {
    renderEpisodesTab(panel, anime);
    return;
  }

  // Overview tab
  const synopsisText = stripHtml(anime.description);
  const synopsisP = document.createElement('p');
  synopsisP.className = 'details-synopsis';
  synopsisP.textContent = synopsisText;
  panel.appendChild(synopsisP);

  const metaGrid = document.createElement('div');
  metaGrid.className = 'details-meta-grid';
  const metaRows = [
    ['Episodes', anime.episodes ? `${anime.episodes}` : anime.status === 'RELEASING' ? 'Ongoing' : 'TBA'],
    ['Duration', anime.duration ? `${anime.duration} min` : 'TBA'],
    ['Season', formatSeason(anime)],
    ['Studio', anime.studios?.nodes?.[0]?.name || 'TBA'],
    ['Source', formatSource(anime.source)],
    ['Status', formatMediaStatus(anime.status)],
    ['Popularity', anime.popularity ? anime.popularity.toLocaleString() : 'N/A'],
    ['Favorites', anime.favourites ? anime.favourites.toLocaleString() : 'N/A'],
  ];
  metaGrid.innerHTML = metaRows
    .map(
      ([label, val]) =>
        `<div class="meta-cell"><div class="meta-label">${escapeHtml(label)}</div><div class="meta-value">${escapeHtml(val)}</div></div>`
    )
    .join('');
  panel.appendChild(metaGrid);

  if (anime.genres?.length) {
    const genreWrap = document.createElement('div');
    genreWrap.className = 'details-genres';
    anime.genres.forEach((genre) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'genre-chip';
      chip.textContent = genre;
      chip.addEventListener('click', () => {
        closeDetailsModal({ skipHash: true });
        state.catalog.genre = genre;
        window.location.hash = `#explore?genre=${encodeURIComponent(genre)}`;
      });
      genreWrap.appendChild(chip);
    });
    panel.appendChild(genreWrap);
  }

  const recs = (anime.recommendations?.nodes || [])
    .map((n) => n?.mediaRecommendation)
    .filter(Boolean);

  if (recs.length) {
    const heading = document.createElement('h3');
    heading.className = 'details-subheading';
    heading.textContent = 'Recommended If You Liked This';
    panel.appendChild(heading);

    const recGrid = document.createElement('div');
    recGrid.className = 'rec-grid';
    recs.slice(0, 8).forEach((rec) => {
      recGrid.appendChild(createAnimeCard(rec, openDetailsModal));
    });
    panel.appendChild(recGrid);
  } else if (isPartial) {
    const note = document.createElement('p');
    note.style.color = 'var(--text-tertiary)';
    note.style.fontSize = '0.86rem';
    note.textContent = 'Loading full details and recommendations...';
    panel.appendChild(note);
  }
}

async function renderEpisodesTab(panel, anime) {
  const settings = getSettings();
  if (!settings.enableStreamLookup) {
    const notice = document.createElement('div');
    notice.className = 'stream-notice';
    notice.innerHTML = `
      <h3>Configure a live AnimeDex Worker backend</h3>
      <p>
        The legacy default worker (<code>api100.anime-dex.workers.dev</code>) currently returns
        <strong>HTTP 404 (Cloudflare error 1042)</strong> and its proxy
        (<code>proxy.techzbots1.workers.dev</code>) returns <strong>HTTP 404</strong>.
        AnimeVerse preserves every AnimeDex endpoint (<code>/search/</code>, <code>/anime/</code>,
        <code>/episode/</code>, <code>/download/</code>) so you can plug in your own live worker URL anytime.
      </p>
      <div style="margin-top: 1rem;">
        <button type="button" class="btn btn-primary btn-sm" id="open-settings-from-ep">Open API &amp; Server Settings</button>
      </div>
    `;
    panel.appendChild(notice);
    notice.querySelector('#open-settings-from-ep').addEventListener('click', () => {
      openSettingsModal();
    });
    return;
  }

  panel.innerHTML = `<p style="color: var(--text-secondary);">Searching configured AnimeDex Worker for episodes...</p>`;
  try {
    const title = anime.title?.romaji || getDisplayTitle(anime);
    const data = await searchAnimeDexEpisodes(title, state.detailsAbort?.signal);
    if (!data.episodes?.length) {
      renderEmptyState(panel, 'No episodes found', `Your configured AnimeDex Worker returned no episodes for "${title}".`);
      return;
    }

    panel.innerHTML = '';
    const playerArea = document.createElement('div');
    playerArea.id = 'stream-player-area';
    panel.appendChild(playerArea);

    const epGrid = document.createElement('div');
    epGrid.className = 'episode-list';

    data.episodes.forEach((ep) => {
      const epNum = Array.isArray(ep) ? ep[0] : ep.number || ep.episode;
      const epId = Array.isArray(ep) ? ep[1] : ep.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ep-btn';
      btn.textContent = `EP ${epNum}`;
      btn.addEventListener('click', async () => {
        epGrid.querySelectorAll('.ep-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        playerArea.innerHTML = `<p style="color: var(--text-secondary); margin-bottom: 1rem;">Loading stream servers for Episode ${escapeHtml(epNum)}...</p>`;
        try {
          const streamRes = await fetchAnimeDexEpisodeStream(epId, state.detailsAbort?.signal);
          const servers = streamRes?.results?.servers || {};
          const entries = Object.entries(servers)
            .map(([name, url]) => [name, sanitizeUrl(url)])
            .filter(([, url]) => Boolean(url));

          if (!entries.length) {
            playerArea.innerHTML = `<div class="stream-notice" style="margin-bottom:1rem;"><p>No playable embed URLs returned for Episode ${escapeHtml(epNum)}.</p></div>`;
            return;
          }

          playerArea.innerHTML = `
            <div class="trailer-wrap">
              <iframe id="animedex-player-frame" src="${escapeHtml(entries[0][1])}" allowfullscreen sandbox="allow-scripts allow-same-origin allow-forms allow-pointer-lock"></iframe>
            </div>
            <div class="day-tabs" style="margin-bottom: 1rem;" id="stream-server-btns"></div>
          `;
          const btnRow = playerArea.querySelector('#stream-server-btns');
          const frame = playerArea.querySelector('#animedex-player-frame');
          entries.forEach(([name, url], i) => {
            const sBtn = document.createElement('button');
            sBtn.type = 'button';
            sBtn.className = `tab-btn ${i === 0 ? 'active' : ''}`;
            sBtn.textContent = name;
            sBtn.addEventListener('click', () => {
              btnRow.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
              sBtn.classList.add('active');
              frame.src = url;
            });
            btnRow.appendChild(sBtn);
          });
        } catch (err) {
          playerArea.innerHTML = `<div class="stream-notice" style="margin-bottom:1rem;"><p>Failed to load episode stream: ${escapeHtml(err.message)}</p></div>`;
        }
      });
      epGrid.appendChild(btn);
    });

    panel.appendChild(epGrid);
  } catch (err) {
    renderEmptyState(
      panel,
      'Worker request failed',
      err.message || 'Could not reach the configured AnimeDex Worker.',
      'Open Settings',
      openSettingsModal
    );
  }
}

/* =====================================================================
 * Settings Modal & Health Diagnostics
 * ===================================================================== */

function openSettingsModal() {
  const settings = getSettings();
  el.cfgAnilist.value = settings.anilistEndpoint;
  el.cfgAnimedex.value = settings.animeDexBaseUrl;
  el.cfgProxy.value = settings.animeDexProxyUrl;
  el.cfgUseProxy.checked = settings.useAnimeDexProxy;
  el.cfgEnableStream.checked = settings.enableStreamLookup;
  el.settingsModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeSettingsModal() {
  el.settingsModal.hidden = true;
  if (el.detailsModal.hidden) document.body.style.overflow = '';
}

function setHealthBadge(badgeEl, status, text) {
  badgeEl.className = `health-badge ${status === 'ok' ? 'ok' : status === 'err' ? 'err' : ''}`;
  badgeEl.textContent = text;
}

/* =====================================================================
 * Event Wiring & Boot
 * ===================================================================== */

function wireEvents() {
  // Header scroll state
  window.addEventListener(
    'scroll',
    () => {
      el.header.classList.toggle('scrolled', window.scrollY > 24);
    },
    { passive: true }
  );

  // Mobile nav
  el.mobileMenuBtn.addEventListener('click', () => {
    const isHidden = el.mobileDrawer.hidden;
    el.mobileDrawer.hidden = !isHidden;
    el.mobileMenuBtn.setAttribute('aria-expanded', String(isHidden));
  });

  // Header search
  el.headerSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = el.headerSearchInput.value.trim();
    state.catalog.search = q;
    el.exploreSearchInput.value = q;
    window.location.hash = q ? `#explore?q=${encodeURIComponent(q)}` : '#explore';
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      e.preventDefault();
      if (state.route === 'explore') el.exploreSearchInput.focus();
      else el.headerSearchInput.focus();
    } else if (e.key === 'Escape') {
      if (!el.settingsModal.hidden) closeSettingsModal();
      else if (!el.detailsModal.hidden) closeDetailsModal();
      else if (!el.mobileDrawer.hidden) closeMobileDrawer();
    }
  });

  // Hero controls
  el.heroPrevBtn.addEventListener('click', () => goToHeroSlide(state.heroIndex - 1));
  el.heroNextBtn.addEventListener('click', () => goToHeroSlide(state.heroIndex + 1));
  el.heroSection.addEventListener('mouseenter', () => {
    state.heroPaused = true;
  });
  el.heroSection.addEventListener('mouseleave', () => {
    state.heroPaused = false;
  });

  // Status retry
  el.statusRetryBtn.addEventListener('click', () => {
    clearApiCache();
    showToast('Refreshing live AniList data...');
    state.homeLoaded = false;
    handleRouteChange();
  });

  // Explore filters
  let searchDebounce = null;
  el.exploreSearchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      state.catalog.search = el.exploreSearchInput.value.trim();
      el.headerSearchInput.value = state.catalog.search;
      loadExploreCatalog(true);
    }, 320);
  });

  el.filterFormat.addEventListener('change', () => {
    state.catalog.format = el.filterFormat.value;
    loadExploreCatalog(true);
  });
  el.filterStatus.addEventListener('change', () => {
    state.catalog.status = el.filterStatus.value;
    loadExploreCatalog(true);
  });
  el.filterSort.addEventListener('change', () => {
    state.catalog.sort = el.filterSort.value;
    loadExploreCatalog(true);
  });
  el.resetFiltersBtn.addEventListener('click', resetExploreFilters);
  el.exploreLoadMoreBtn.addEventListener('click', () => {
    if (!state.catalog.hasNextPage) return;
    state.catalog.page += 1;
    loadExploreCatalog(false);
  });

  // Watchlist tabs
  el.watchlistStatusTabs.querySelectorAll('[data-watch-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.watchlistFilter = btn.dataset.watchFilter;
      el.watchlistStatusTabs.querySelectorAll('[data-watch-filter]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderWatchlistView();
    });
  });

  el.clearWatchlistBtn.addEventListener('click', () => {
    if (confirm('Clear all saved anime from your watchlist?')) {
      clearWatchlist();
      renderWatchlistView();
      showToast('Watchlist cleared');
    }
  });

  // Modal close handlers
  el.detailsCloseBtn.addEventListener('click', () => closeDetailsModal());
  el.detailsModal.addEventListener('click', (e) => {
    if (e.target === el.detailsModal) closeDetailsModal();
  });

  el.openSettingsBtn.addEventListener('click', openSettingsModal);
  el.footerSettingsBtn.addEventListener('click', openSettingsModal);
  el.settingsCloseBtn.addEventListener('click', closeSettingsModal);
  el.settingsModal.addEventListener('click', (e) => {
    if (e.target === el.settingsModal) closeSettingsModal();
  });

  el.footerClearCacheBtn.addEventListener('click', () => {
    clearApiCache();
    state.homeLoaded = false;
    handleRouteChange();
    showToast('Live cache refreshed', 'success');
  });

  // Settings form
  el.testAnilistBtn.addEventListener('click', async () => {
    setHealthBadge(el.healthAnilist, '', 'Checking...');
    const res = await testAniListHealth(el.cfgAnilist.value.trim());
    setHealthBadge(el.healthAnilist, res.ok ? 'ok' : 'err', res.message);
  });

  el.testAnimedexBtn.addEventListener('click', async () => {
    setHealthBadge(el.healthAnimedex, '', 'Checking...');
    const res = await testAnimeDexHealth(
      el.cfgAnimedex.value.trim(),
      el.cfgProxy.value.trim(),
      el.cfgUseProxy.checked
    );
    setHealthBadge(el.healthAnimedex, res.ok ? 'ok' : 'err', res.message);
  });

  el.resetSettingsBtn.addEventListener('click', () => {
    const defaults = resetSettings();
    el.cfgAnilist.value = defaults.anilistEndpoint;
    el.cfgAnimedex.value = defaults.animeDexBaseUrl;
    el.cfgProxy.value = defaults.animeDexProxyUrl;
    el.cfgUseProxy.checked = defaults.useAnimeDexProxy;
    el.cfgEnableStream.checked = defaults.enableStreamLookup;
    setHealthBadge(el.healthAnilist, '', 'Defaults restored');
    setHealthBadge(el.healthAnimedex, '', 'Defaults restored');
    showToast('Restored default endpoint settings');
  });

  el.settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    saveSettings({
      anilistEndpoint: el.cfgAnilist.value,
      animeDexBaseUrl: el.cfgAnimedex.value,
      animeDexProxyUrl: el.cfgProxy.value,
      useAnimeDexProxy: el.cfgUseProxy.checked,
      enableStreamLookup: el.cfgEnableStream.checked,
    });
    clearApiCache();
    showToast('Settings saved', 'success');
    closeSettingsModal();
    if (state.activeDetailsAnime && state.activeDetailsTab === 'episodes' && !el.detailsModal.hidden) {
      renderDetailsTabPanel(state.activeDetailsAnime, false);
    }
  });

  window.addEventListener('hashchange', handleRouteChange);
}

function init() {
  populateSelect(el.filterFormat, FORMAT_OPTIONS);
  populateSelect(el.filterStatus, STATUS_OPTIONS);
  populateSelect(el.filterSort, SORT_OPTIONS);
  el.filterSort.value = state.catalog.sort;
  renderGenreChips();
  renderDayTabs(el.homeScheduleTabs);
  renderDayTabs(el.fullScheduleTabs);
  updateWatchlistBadge();
  wireEvents();
  handleRouteChange();
}

init();

import { FALLBACK_HERO_IMG, FALLBACK_POSTER_IMG } from './config.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(rawUrl, fallback = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('./') || trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function stripHtml(raw) {
  if (!raw) return 'No synopsis is currently available for this title.';
  const withNewlines = String(raw)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n');
  const doc = new DOMParser().parseFromString(withNewlines, 'text/html');
  const clean = (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  return clean || 'No synopsis is currently available for this title.';
}

export function getDisplayTitle(anime) {
  if (!anime?.title) return 'Untitled Anime';
  return (
    anime.title.english ||
    anime.title.userPreferred ||
    anime.title.romaji ||
    anime.title.native ||
    'Untitled Anime'
  );
}

export function getPosterUrl(anime) {
  return sanitizeUrl(anime?.coverImage?.extraLarge || anime?.coverImage?.large, FALLBACK_POSTER_IMG);
}

export function getBannerUrl(anime) {
  return sanitizeUrl(
    anime?.bannerImage || anime?.coverImage?.extraLarge || anime?.coverImage?.large,
    FALLBACK_HERO_IMG
  );
}

export function formatScore(score) {
  if (!Number.isFinite(score) || score <= 0) return 'N/A';
  return (score / 10).toFixed(1);
}

export function formatMediaStatus(status) {
  switch (status) {
    case 'RELEASING':
      return 'Airing';
    case 'FINISHED':
      return 'Finished';
    case 'NOT_YET_RELEASED':
      return 'Upcoming';
    case 'CANCELLED':
      return 'Cancelled';
    case 'HIATUS':
      return 'Hiatus';
    default:
      return status || 'Unknown';
  }
}

export function formatSeason(anime) {
  if (anime?.season && anime?.seasonYear) {
    const s = anime.season.charAt(0) + anime.season.slice(1).toLowerCase();
    return `${s} ${anime.seasonYear}`;
  }
  return String(anime?.seasonYear || anime?.startDate?.year || 'TBA');
}

export function formatSource(source) {
  if (!source) return 'Unknown';
  return source
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function formatAirTime(unixSeconds) {
  if (!unixSeconds) return 'Time TBA';
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(unixSeconds * 1000));
  } catch {
    return 'Time TBA';
  }
}

export function formatCountdown(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function formatEpisodesLabel(anime) {
  if (anime?.episodes) {
    return `${anime.episodes} EP`;
  }
  if (anime?.nextAiringEpisode?.episode) {
    return `EP ${anime.nextAiringEpisode.episode - 1}`;
  }
  return anime?.status === 'RELEASING' ? 'Ongoing' : 'TBA';
}

export const ICONS = {
  star: '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 2.4l2.9 6.2 6.8.8-5 4.7 1.3 6.8-6-3.3-6 3.3 1.3-6.8-5-4.7 6.8-.8z"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  info: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  external: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
};

export function attachImgFallback(imgEl, fallbackSrc = FALLBACK_POSTER_IMG) {
  if (!imgEl) return;
  imgEl.addEventListener(
    'error',
    () => {
      if (imgEl.dataset.fallbackApplied === '1') return;
      imgEl.dataset.fallbackApplied = '1';
      imgEl.src = fallbackSrc;
    },
    { once: true }
  );
}

export function createAnimeCard(anime, onOpen, options = {}) {
  const { showWatchBadge = false, watchStatus = '' } = options;
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'anime-card';
  card.dataset.animeId = String(anime.id);

  const title = getDisplayTitle(anime);
  const poster = getPosterUrl(anime);
  const score = formatScore(anime.averageScore);
  const epLabel = formatEpisodesLabel(anime);
  const year = anime.seasonYear || anime.startDate?.year || '';
  const statusLabel = formatMediaStatus(anime.status);

  const watchBadgeMap = {
    watching: 'Watching',
    plan_to_watch: 'Planned',
    completed: 'Completed',
  };

  const topLeftBadge = showWatchBadge && watchStatus
    ? `<span class="badge-chip badge-airing">${escapeHtml(watchBadgeMap[watchStatus] || watchStatus.replace(/_/g, ' '))}</span>`
    : anime.status === 'RELEASING'
    ? '<span class="badge-chip badge-airing">Airing</span>'
    : `<span class="badge-chip">${escapeHtml(anime.format || 'TV')}</span>`;

  const topRightBadge =
    score !== 'N/A'
      ? `<span class="badge-chip badge-score">${ICONS.star}${escapeHtml(score)}</span>`
      : '';

  card.setAttribute('aria-label', `${title} — ${statusLabel}`);
  card.innerHTML = `
    <div class="anime-poster-wrap">
      <img src="${escapeHtml(poster)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async" />
      <div class="poster-overlay" aria-hidden="true"></div>
      <div class="poster-badge-top">
        ${topLeftBadge}
        ${topRightBadge}
      </div>
      <div class="poster-bottom-meta">
        <span>${escapeHtml(epLabel)}</span>
        <span>${escapeHtml(year)}</span>
      </div>
    </div>
    <div class="anime-card-title">${escapeHtml(title)}</div>
    <div class="anime-card-meta">
      <span>${escapeHtml(anime.format || 'TV')}</span>
      <span aria-hidden="true">•</span>
      <span>${escapeHtml(anime.genres?.slice(0, 2).join(', ') || statusLabel)}</span>
    </div>
  `;

  attachImgFallback(card.querySelector('img'), FALLBACK_POSTER_IMG);
  card.addEventListener('click', () => onOpen(anime.id, anime));
  return card;
}

export function createScheduleCard(entry, onOpen) {
  const anime = entry.media;
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'schedule-card';

  const title = getDisplayTitle(anime);
  const poster = getPosterUrl(anime);
  const timeText = formatAirTime(entry.airingAt);
  const score = formatScore(anime.averageScore);
  const subParts = [`Episode ${entry.episode || '?'}`, anime.format || 'TV'];
  if (score !== 'N/A') subParts.push(`★ ${score}`);

  card.innerHTML = `
    <img class="schedule-thumb" src="${escapeHtml(poster)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async" />
    <div class="schedule-info">
      <div class="schedule-time">${escapeHtml(timeText)}</div>
      <div class="schedule-title">${escapeHtml(title)}</div>
      <div class="schedule-sub">${escapeHtml(subParts.join(' • '))}</div>
    </div>
  `;

  attachImgFallback(card.querySelector('img'), FALLBACK_POSTER_IMG);
  card.addEventListener('click', () => onOpen(anime.id, anime));
  return card;
}

export function renderCardSkeletons(container, count = 6) {
  container.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `
      <div class="skeleton skeleton-poster"></div>
      <div class="skeleton skeleton-line"></div>
      <div class="skeleton skeleton-line skeleton-line-sm"></div>
    `;
    frag.appendChild(el);
  }
  container.appendChild(frag);
}

export function renderScheduleSkeletons(container, count = 6) {
  container.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const el = document.createElement('div');
    el.className = 'skeleton skeleton-schedule';
    el.setAttribute('aria-hidden', 'true');
    frag.appendChild(el);
  }
  container.appendChild(frag);
}

export function renderEmptyState(container, title, message, actionLabel = '', onAction = null) {
  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'empty-state';

  const heading = document.createElement('h3');
  heading.textContent = title;
  wrap.appendChild(heading);

  const para = document.createElement('p');
  para.textContent = message;
  wrap.appendChild(para);

  if (actionLabel && typeof onAction === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary btn-sm';
    btn.textContent = actionLabel;
    btn.addEventListener('click', onAction);
    wrap.appendChild(btn);
  }

  container.appendChild(wrap);
}

export function showToast(message, variant = 'info') {
  const region = document.getElementById('toast-region');
  if (!region) return;

  const toast = document.createElement('div');
  toast.className = `toast ${variant === 'error' ? 'toast-error' : variant === 'success' ? 'toast-success' : ''}`;
  toast.textContent = message;
  region.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 220ms ease';
    setTimeout(() => toast.remove(), 240);
  }, 3000);
}

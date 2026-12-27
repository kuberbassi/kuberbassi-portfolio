import type { Project } from '../types';

export const PREVIEW_CACHE_TTL_MS = 30 * 60 * 1000;
export const MIN_REAL_PREVIEW_WIDTH = 600;
export const MSHOTS_RETRY_DELAYS_MS = [2500, 5000, 8500] as const;

interface CachedPreview {
  url: string;
  cachedAt: number;
}

export interface PreviewManifestEntry {
  url: string;
  logo?: string;
  updatedAt?: string;
  capturedAt?: string;
}

export type PreviewManifest = Record<string, PreviewManifestEntry>;

const resolvedPreviewSources = new Map<string, CachedPreview>();
let previewManifest: PreviewManifest | null = null;
let previewManifestRequest: Promise<PreviewManifest> | null = null;

export function getLoadedPreviewManifest(): PreviewManifest | null {
  return previewManifest;
}

export function setPreviewManifestForTests(manifest: PreviewManifest | null) {
  previewManifest = manifest;
  previewManifestRequest = null;
}

export function loadPreviewManifest(): Promise<PreviewManifest> {
  if (previewManifest) return Promise.resolve(previewManifest);
  if (previewManifestRequest) return previewManifestRequest;
  if (typeof fetch !== 'function') return Promise.resolve({});

  previewManifestRequest = fetch('/previews/manifest.json', { cache: 'no-cache' })
    .then(async (res) => {
      if (!res.ok) return {};
      const data = await res.json();
      return data && typeof data === 'object' ? (data as PreviewManifest) : {};
    })
    .catch(() => ({}))
    .then((data) => {
      previewManifest = data;
      return data;
    });
  return previewManifestRequest;
}

const safeUrl = (value: string): URL | null => {
  try {
    return new URL(value, typeof window !== 'undefined' ? window.location.origin : 'https://www.kuberbassi.com');
  } catch {
    return null;
  }
};

const isGithubOpenGraphImage = (value: string) => safeUrl(value)?.hostname === 'opengraph.githubassets.com';

const isOwnPortfolioUrl = (value: string) => {
  const parsed = safeUrl(value);
  if (!parsed) return false;
  const host = parsed.hostname.toLowerCase();
  const isPortfolioHost = host === 'kuberbassi.com' || host === 'www.kuberbassi.com';
  const isRootPath = parsed.pathname === '/' || parsed.pathname === '';
  return isPortfolioHost && isRootPath;
};

/**
 * Generates a deterministic cache-busting key tied to the repository's last
 * update timestamp (YYYYMMDD-HH UTC), falling back to the current UTC day so
 * live captures never stay pinned to a static version forever.
 */
export function getPreviewVersionKey(project: Project, now = new Date()): string {
  const source = project.updatedAt ? new Date(project.updatedAt) : null;
  const date = source && !Number.isNaN(source.getTime()) ? source : now;
  const iso = date.toISOString();
  const day = iso.slice(0, 10).replace(/-/g, '');
  const hour = iso.slice(11, 13);
  return source && !Number.isNaN(source.getTime()) ? `${day}-${hour}` : day;
}

export function getPreviewCacheKey(project: Project, now = new Date()): string {
  return `${project.slug}::${getPreviewVersionKey(project, now)}`;
}

export const getCachedPreview = (cacheKey: string, now = Date.now()): string => {
  const entry = resolvedPreviewSources.get(cacheKey);
  if (!entry) return '';
  if (now - entry.cachedAt > PREVIEW_CACHE_TTL_MS) {
    resolvedPreviewSources.delete(cacheKey);
    return '';
  }
  return entry.url;
};

export const setCachedPreview = (cacheKey: string, url: string) => {
  resolvedPreviewSources.set(cacheKey, { url, cachedAt: Date.now() });
};

export const deleteCachedPreview = (cacheKey: string) => {
  resolvedPreviewSources.delete(cacheKey);
};

export const clearPreviewCache = () => {
  resolvedPreviewSources.clear();
};

const githubPreviewUrl = (project: Project) => {
  if (project.img && !isGithubOpenGraphImage(project.img)) {
    return project.img;
  }
  const repository = project.github?.match(/github\.com\/([^/]+\/[^/#?]+)/i)?.[1]
    ?? `kuberbassi/${project.slug}`;
  return `https://opengraph.githubassets.com/1/${repository}`;
};

const microlinkPreviewUrl = (link: string, versionKey: string) =>
  `https://api.microlink.io/?url=${encodeURIComponent(link)}&screenshot=true&meta=false&embed=screenshot.url&viewport.width=1200&viewport.height=750&waitUntil=networkidle0&waitForTimeout=3500&v=${encodeURIComponent(versionKey)}`;

const mshotsPreviewUrl = (link: string, versionKey: string, retryAttempt = 0) => {
  const retryParam = retryAttempt > 0 ? `&r=${retryAttempt}` : '';
  return `https://s.wordpress.com/mshots/v1/${encodeURIComponent(link)}?w=1200&h=750&v=${encodeURIComponent(versionKey)}${retryParam}`;
};

export function getPreviewCandidates(
  project: Project,
  now = new Date(),
  manifest: PreviewManifest | null = previewManifest,
): string[] {
  const fallback = githubPreviewUrl(project);
  if (project.img && !isGithubOpenGraphImage(project.img)) {
    return [project.img, fallback].filter((url, idx, list) => list.indexOf(url) === idx);
  }
  if (!project.link) return [fallback];
  const versionKey = getPreviewVersionKey(project, now);
  const candidates: string[] = [];
  const manifestEntry = manifest?.[project.slug.toLowerCase()];
  if (manifestEntry?.url) {
    const manifestVersion = manifestEntry.updatedAt ?? manifestEntry.capturedAt ?? versionKey;
    candidates.push(`${manifestEntry.url}?v=${encodeURIComponent(manifestVersion)}`);
  }
  if (isOwnPortfolioUrl(project.link)) {
    candidates.push('/og-image.jpg', fallback);
    return candidates;
  }
  candidates.push(
    microlinkPreviewUrl(project.link, versionKey),
    mshotsPreviewUrl(project.link, versionKey),
    fallback,
  );
  return candidates;
}

export const isMshotsUrl = (value: string) => value.includes('s.wordpress.com/mshots/v1/');
export const isLocalAsset = (value: string) => value.startsWith('/');

export const withMshotsRetry = (url: string, attempt: number) => {
  if (attempt <= 0) return url;
  const cleaned = url.replace(/&r=\d+$/, '');
  return `${cleaned}&r=${attempt}`;
};

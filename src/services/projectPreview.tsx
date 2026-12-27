import { useEffect, useRef, useState } from 'react';
import type { Project } from '../types';
import {
  deleteCachedPreview,
  getCachedPreview,
  getLoadedPreviewManifest,
  getPreviewCacheKey,
  getPreviewCandidates,
  isLocalAsset,
  isMshotsUrl,
  loadPreviewManifest,
  MIN_REAL_PREVIEW_WIDTH,
  MSHOTS_RETRY_DELAYS_MS,
  setCachedPreview,
  withMshotsRetry,
  type PreviewManifest,
} from './previewUrls';

export function ProjectPreviewImage({
  project,
  eager = false,
  className = '',
  placeholderClassName = '',
  observerRootSelector,
}: {
  project: Project;
  eager?: boolean;
  className?: string;
  placeholderClassName?: string;
  observerRootSelector?: string;
}) {
  const cacheKey = getPreviewCacheKey(project);
  const [manifest, setManifest] = useState<PreviewManifest | null>(() => getLoadedPreviewManifest());
  const manifestReady = manifest !== null;
  const candidates = getPreviewCandidates(project, undefined, manifest);
  const remembered = getCachedPreview(cacheKey);
  const rootRef = useRef<HTMLDivElement>(null);
  const retryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (manifestReady) return;
    let active = true;
    loadPreviewManifest().then((loadedManifest) => {
      if (active) setManifest(loadedManifest);
    });
    return () => {
      active = false;
    };
  }, [manifestReady]);

  const [stateKey, setStateKey] = useState(cacheKey);
  const [activated, setActivated] = useState(
    () => eager || Boolean(remembered) || !('IntersectionObserver' in window),
  );
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [mshotsRetry, setMshotsRetry] = useState(0);
  const [loaded, setLoaded] = useState(false);

  // Reset per-project preview state cleanly when switching projects or versions.
  if (stateKey !== cacheKey) {
    setStateKey(cacheKey);
    setCandidateIndex(0);
    setMshotsRetry(0);
    setLoaded(false);
    setActivated(eager || Boolean(remembered) || !('IntersectionObserver' in window));
  }

  useEffect(() => () => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, [cacheKey]);

  useEffect(() => {
    if (eager) {
      setActivated(true);
      return;
    }
    if (activated) return;
    const root = rootRef.current;
    if (!root || !('IntersectionObserver' in window)) return;
    const viewport = observerRootSelector ? root.closest<HTMLElement>(observerRootSelector) : null;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setActivated(true);
      observer.disconnect();
    }, { root: viewport, rootMargin: '0px 420px' });
    observer.observe(root);
    return () => observer.disconnect();
  }, [activated, eager, observerRootSelector]);

  const activeCandidate = candidates[candidateIndex] ?? candidates[candidates.length - 1];
  const resolvedCandidate = isMshotsUrl(activeCandidate)
    ? withMshotsRetry(activeCandidate, mshotsRetry)
    : activeCandidate;
  const visibleSrc = activated && manifestReady ? (remembered || resolvedCandidate) : '';

  const advanceCandidate = () => {
    if (candidateIndex + 1 < candidates.length) {
      setMshotsRetry(0);
      setCandidateIndex((prev) => prev + 1);
    }
  };

  return (
    <div className={`${className}${loaded ? ' is-loaded' : ''}`.trim()} ref={rootRef}>
      {placeholderClassName ? <span className={placeholderClassName} aria-hidden="true" /> : null}
      {visibleSrc ? (
        <img
          src={visibleSrc}
          draggable={false}
          alt={`${project.title} project preview`}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onDragStart={(event) => event.preventDefault()}
          onLoad={(event) => {
            const img = event.currentTarget;
            // WordPress mShots serves a small 400x300 "Generating preview..." placeholder
            // while rendering; reject and retry instead of caching or displaying it.
            if (isMshotsUrl(visibleSrc) && img.naturalWidth > 0 && img.naturalWidth < MIN_REAL_PREVIEW_WIDTH) {
              setLoaded(false);
              if (mshotsRetry < MSHOTS_RETRY_DELAYS_MS.length) {
                const delay = MSHOTS_RETRY_DELAYS_MS[mshotsRetry];
                if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
                retryTimerRef.current = window.setTimeout(() => {
                  retryTimerRef.current = null;
                  setMshotsRetry((prev) => prev + 1);
                }, delay);
              } else {
                advanceCandidate();
              }
              return;
            }
            if (isLocalAsset(visibleSrc) || img.naturalWidth === 0 || img.naturalWidth >= MIN_REAL_PREVIEW_WIDTH) {
              setCachedPreview(cacheKey, visibleSrc);
            }
            setLoaded(true);
          }}
          onError={() => {
            setLoaded(false);
            if (remembered) {
              deleteCachedPreview(cacheKey);
            }
            advanceCandidate();
          }}
        />
      ) : null}
    </div>
  );
}

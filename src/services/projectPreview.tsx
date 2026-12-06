import { useEffect, useRef, useState } from 'react';
import type { Project } from '../types';

const resolvedPreviewSources = new Map<string, string>();

const isGithubOpenGraphImage = (value: string) => {
  try {
    return new URL(value, window.location.origin).hostname === 'opengraph.githubassets.com';
  } catch {
    return false;
  }
};

const githubPreviewUrl = (project: Project) => {
  if (project.img && !isGithubOpenGraphImage(project.img)) {
    return project.img;
  }
  const repository = project.github?.match(/github\.com\/([^/]+\/[^/#?]+)/i)?.[1]
    ?? `kuberbassi/${project.slug}`;
  return `https://opengraph.githubassets.com/1/${repository}`;
};

const livePreviewUrl = (project: Project) => {
  if (project.img && !isGithubOpenGraphImage(project.img)) {
    return project.img;
  }
  if (!project.link) return githubPreviewUrl(project);
  return `https://s.wordpress.com/mshots/v1/${encodeURIComponent(project.link)}?w=1200&h=750&v=2`;
};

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
  const fallback = githubPreviewUrl(project);
  const primary = livePreviewUrl(project);
  const remembered = resolvedPreviewSources.get(project.slug) ?? '';
  const rootRef = useRef<HTMLDivElement>(null);
  const [activated, setActivated] = useState(
    () => eager || Boolean(remembered) || !('IntersectionObserver' in window),
  );
  const [src, setSrc] = useState(remembered);
  const [loaded, setLoaded] = useState(false);
  const visibleSrc = src || (activated ? primary : '');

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
          onLoad={() => {
            resolvedPreviewSources.set(project.slug, visibleSrc);
            setLoaded(true);
          }}
          onError={() => {
            setLoaded(false);
            if (visibleSrc === fallback) return;
            setSrc(fallback);
          }}
        />
      ) : null}
    </div>
  );
}

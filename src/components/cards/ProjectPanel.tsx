import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, X } from 'lucide-react';
import type { Project } from '../../types';
import { ProjectPreviewImage } from '../../services/projectPreview';
import { loadPreviewManifest } from '../../services/previewUrls';
import { fetchReadme, parseRepository, renderReadme } from '../../services/readme';
import { listenForPortfolioEvent, portfolioEvents } from '../../utils/portfolioEvents';
import './ProjectPanel.css';

interface ProjectPanelProps {
  project: Project;
  onClosed: () => void;
}

type ReadmeState =
  | { status: 'loading' }
  | { status: 'ready'; html: string }
  | { status: 'empty' }
  | { status: 'error' };

const CLOSE_MS = 280;
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
const LOGO_PATHS = [
  'public/logo.svg',
  'public/favicon.svg',
  'assets/logo.svg',
  'frontend/public/favicon.svg',
  'web/public/favicon.svg',
  'site/logo.svg',
  'favicon.svg',
  'logo.svg',
  'frontend/public/favicon-64.png',
  'public/favicon-dark.png',
  'public/favicon-64.png',
  'public/favicon.png',
  'public/assets/icons/KuberBassi.svg',
] as const;

const resolvedLogos = new Map<string, Promise<string | null>>();

function isOwnPortfolioLink(link?: string) {
  if (!link) return false;
  try {
    const parsed = new URL(link);
    const host = parsed.hostname.toLowerCase();
    return (host === 'kuberbassi.com' || host === 'www.kuberbassi.com')
      && (parsed.pathname === '/' || parsed.pathname === '');
  } catch {
    return false;
  }
}

/**
 * Resolves a project logo using a single cached GitHub tree request instead of
 * probing 17 raw URLs via <img> tags (which floods DevTools with 404 errors).
 */
function resolveProjectLogo(repository: string | null, slug: string, link?: string): Promise<string | null> {
  if (isOwnPortfolioLink(link)) return Promise.resolve('/favicon.svg');
  const cacheKey = repository ?? slug;
  const cached = resolvedLogos.get(cacheKey);
  if (cached) return cached;

  const request = (async () => {
    const manifest = await loadPreviewManifest();
    const manifestLogo = manifest[slug.toLowerCase()]?.logo;
    if (manifestLogo) return manifestLogo;
    if (!repository) return null;
    try {
      const response = await fetch(`https://api.github.com/repos/${repository}/git/trees/HEAD?recursive=1`, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) return null;
      const payload = await response.json() as { tree?: Array<{ path?: string }> };
      const files = new Set((payload.tree ?? []).map((entry) => entry.path).filter((p): p is string => Boolean(p)));
      const match = [...LOGO_PATHS, `extension/assets/${slug}.svg`].find((candidate) => files.has(candidate));
      if (match) {
        return `https://raw.githubusercontent.com/${repository}/HEAD/${match}`;
      }
    } catch {
      /* ignore network/API errors and fall back to monogram */
    }
    return null;
  })();

  resolvedLogos.set(cacheKey, request);
  return request;
}
const MERMAID_CDN_URLS = [
  'https://cdn.jsdelivr.net/npm/mermaid@12/dist/mermaid.esm.min.mjs',
  'https://unpkg.com/mermaid@12/dist/mermaid.esm.min.mjs',
] as const;

interface MermaidRuntime {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, definition: string) => Promise<{ svg: string }>;
}

let mermaidLoader: Promise<MermaidRuntime> | null = null;
let mermaidInitialized = false;
let mermaidSequence = 0;

async function loadMermaid(): Promise<MermaidRuntime> {
  if (!mermaidLoader) {
    mermaidLoader = (async () => {
      for (const url of MERMAID_CDN_URLS) {
        try {
          const mod = await import(/* @vite-ignore */ url) as { default?: MermaidRuntime };
          if (mod?.default) return mod.default;
        } catch {
          /* try next CDN mirror */
        }
      }
      throw new Error('Mermaid runtime unavailable');
    })().catch((error) => {
      mermaidLoader = null;
      throw error;
    });
  }
  return mermaidLoader;
}

function ProjectLogo({ project, repository }: { project: Project; repository: string | null }) {
  const [src, setSrc] = useState<string | null>(() => (isOwnPortfolioLink(project.link) ? '/favicon.svg' : null));

  useEffect(() => {
    if (isOwnPortfolioLink(project.link)) {
      setSrc('/favicon.svg');
      return;
    }
    let cancelled = false;
    resolveProjectLogo(repository, project.slug, project.link).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [project.link, project.slug, repository]);

  if (!src) {
    return <span className="project-panel__logo project-panel__logo--text" aria-hidden="true">{project.title.charAt(0)}</span>;
  }

  return (
    <img
      className="project-panel__logo"
      src={src}
      alt=""
      decoding="async"
      onError={() => setSrc(null)}
    />
  );
}

export function ProjectPanel({ project, onClosed }: ProjectPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef(0);
  const touchStartY = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);
  const [readme, setReadme] = useState<ReadmeState>({ status: 'loading' });
  const repository = parseRepository(project.github);

  const close = useCallback(() => {
    setVisible(false);
    window.clearTimeout(closeTimer.current);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    closeTimer.current = window.setTimeout(onClosed, reduced ? 0 : CLOSE_MS);
  }, [onClosed]);

  useEffect(() => {
    const removeNavigate = listenForPortfolioEvent(portfolioEvents.navigate, close);
    window.addEventListener('hashchange', close);
    return () => {
      removeNavigate();
      window.removeEventListener('hashchange', close);
    };
  }, [close]);

  // Entrance animation, scroll lock, and focus restoration.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => {
      setVisible(true);
      panelRef.current?.querySelector<HTMLElement>('.project-panel__close')?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(closeTimer.current);
      root.style.overflow = previousOverflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  // README fetch + render. The shared request is never tied to one effect run,
  // so React StrictMode remounts and fast reopen cannot leave it stuck loading.
  useEffect(() => {
    let cancelled = false;
    if (!repository) {
      setReadme({ status: 'empty' });
      return;
    }
    setReadme({ status: 'loading' });
    fetchReadme(repository)
      .then(async (markdown) => {
        if (!markdown?.trim()) return cancelled ? undefined : setReadme({ status: 'empty' });
        const html = await renderReadme(markdown, repository);
        if (!cancelled) setReadme({ status: 'ready', html });
      })
      .catch(() => {
        if (!cancelled) setReadme({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [repository]);

  // Lazy-render Mermaid fenced code blocks only when present in the README.
  useEffect(() => {
    if (readme.status !== 'ready') return;
    const container = bodyRef.current;
    if (!container) return;
    const blocks = Array.from(
      container.querySelectorAll<HTMLElement>('pre > code.language-mermaid, pre > code.lang-mermaid'),
    );
    if (blocks.length === 0) return;

    let cancelled = false;
    (async () => {
      try {
        const mermaid = await loadMermaid();
        if (cancelled) return;
        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'strict',
            theme: 'base',
            themeVariables: {
              darkMode: true,
              background: '#0a0a09',
              primaryColor: '#161512',
              primaryTextColor: '#f5f3ef',
              primaryBorderColor: '#d5b27e',
              lineColor: '#d5b27e',
              secondaryColor: '#121210',
              tertiaryColor: '#191917',
              edgeLabelBackground: '#0a0a09',
              clusterBkg: '#11110f',
              clusterBorder: 'rgba(213, 178, 126, 0.3)',
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontSize: '13px',
            },
          });
          mermaidInitialized = true;
        }
        for (const codeEl of blocks) {
          if (cancelled) return;
          const pre = codeEl.parentElement;
          const definition = codeEl.textContent?.trim();
          if (!pre || !definition) continue;
          try {
            mermaidSequence += 1;
            const { svg } = await mermaid.render(`kb-mermaid-${mermaidSequence}`, definition);
            if (cancelled) return;
            const wrapper = document.createElement('div');
            wrapper.className = 'markdown-mermaid';
            wrapper.setAttribute('role', 'img');
            wrapper.setAttribute('aria-label', 'Architecture diagram');
            wrapper.innerHTML = svg;
            pre.replaceWith(wrapper);
          } catch {
            /* Keep raw code block as fallback if diagram syntax fails */
          }
        }
      } catch {
        /* Ignore mermaid chunk load failure and retain code block */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [readme]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
      .filter((node) => node.offsetParent !== null);
    if (!nodes.length) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onBodyClick = (event: React.MouseEvent) => {
    const anchor = (event.target as HTMLElement).closest('a');
    const href = anchor?.getAttribute('href');
    if (!anchor || !href?.startsWith('#')) return;
    event.preventDefault();
    const id = decodeURIComponent(href.slice(1));
    bodyRef.current?.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return createPortal(
    <div className={`project-panel${visible ? ' is-open' : ''}`} onKeyDown={onKeyDown}>
      <div className="project-panel__backdrop" onClick={close} aria-hidden="true" />
      <div
        className="project-panel__sheet"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-panel-title"
      >
        <div
          className="project-panel__handle"
          aria-hidden="true"
          onTouchStart={(event) => {
            touchStartY.current = event.touches[0]?.clientY ?? null;
          }}
          onTouchEnd={(event) => {
            const startY = touchStartY.current;
            touchStartY.current = null;
            const endY = event.changedTouches[0]?.clientY;
            if (startY !== null && endY !== undefined && endY - startY > 64) close();
          }}
        >
          <span />
        </div>

        <header
          className="project-panel__header"
          onTouchStart={(event) => {
            if ((event.target as HTMLElement).closest('a, button')) return;
            touchStartY.current = event.touches[0]?.clientY ?? null;
          }}
          onTouchEnd={(event) => {
            const startY = touchStartY.current;
            touchStartY.current = null;
            const endY = event.changedTouches[0]?.clientY;
            if (startY !== null && endY !== undefined && endY - startY > 64) close();
          }}
        >
          <ProjectLogo key={project.slug} project={project} repository={repository} />
          <div className="project-panel__heading">
            <h2 id="project-panel-title">{project.title}</h2>
            <p>{[project.stat, project.year].join(' · ')}</p>
          </div>
          <div className="project-panel__actions">
            {project.link && (
              <a href={project.link} target="_blank" rel="noopener noreferrer">
                Live <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            )}
            {project.github && (
              <a href={project.github} target="_blank" rel="noopener noreferrer">
                Source <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            )}
            <button type="button" className="project-panel__close" onClick={close} aria-label="Close project details">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="project-panel__scroll" data-lenis-prevent>
          <div className="project-panel__body" ref={bodyRef} onClick={onBodyClick}>
            {readme.status === 'loading' && (
              <div className="project-panel__skeleton" role="status" aria-label="Loading README">
                <span /><span /><span />
              </div>
            )}
            {readme.status === 'ready' && (
              <article className="markdown-body" dangerouslySetInnerHTML={{ __html: readme.html }} />
            )}
            {(readme.status === 'empty' || readme.status === 'error') && (
              <div className="project-panel__empty" role="status">
                <p>{project.desc}</p>
                <span>{readme.status === 'error' ? 'The README could not be loaded.' : 'No README available.'}</span>
              </div>
            )}

            {readme.status !== 'loading' && (
              <figure className="project-panel__preview">
                <figcaption>Preview</figcaption>
                <ProjectPreviewImage
                  project={project}
                  eager
                  className="project-panel__preview-frame"
                  placeholderClassName="project-panel__preview-placeholder"
                />
              </figure>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Code2, ExternalLink, MoveHorizontal, Star } from 'lucide-react';
import type { Project } from '../../types';
import { ProjectPreviewImage } from '../../services/projectPreview';
import Carousel, { type CarouselHandle } from '../Carousel';
import SpecularButton from '../SpecularButton';
import './RepositoryGallery.css';

const ProjectPanel = lazy(() =>
  import('./ProjectPanel').then(({ ProjectPanel: Component }) => ({ default: Component })),
);

interface RepositoryGalleryProps {
  projects: Project[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

interface ResponsiveLayout {
  visibleCount: number;
  gap: number;
}

const getResponsiveLayout = (): ResponsiveLayout => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return { visibleCount: 3, gap: 22 };
  }
  if (window.matchMedia('(min-width: 1024px)').matches) {
    return { visibleCount: 3, gap: 22 };
  }
  if (window.matchMedia('(min-width: 640px)').matches) {
    return { visibleCount: 2, gap: 18 };
  }
  return { visibleCount: 1, gap: 14 };
};

function ProjectCard({ project, eager, onOpen }: {
  project: Project;
  eager: boolean;
  onOpen: (project: Project) => void;
}) {
  const cardRef = useRef<HTMLElement>(null);

  const updateParallax = (clientX: number, clientY: number) => {
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (clientX - rect.left) / rect.width - 0.5;
    const ny = (clientY - rect.top) / rect.height - 0.5;
    card.style.setProperty('--parallax-x', `${(-nx * 10).toFixed(2)}px`);
    card.style.setProperty('--parallax-y', `${(-ny * 8).toFixed(2)}px`);
  };

  const resetParallax = () => {
    const card = cardRef.current;
    if (!card) return;
    card.style.setProperty('--parallax-x', '0px');
    card.style.setProperty('--parallax-y', '0px');
  };

  return (
    <article
      ref={cardRef}
      className="repo-gallery-card"
      onPointerMove={(event) => {
        if (event.pointerType === 'touch') return;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        updateParallax(event.clientX, event.clientY);
      }}
      onPointerLeave={resetParallax}
    >
      <div
        className="repo-gallery-card__media"
        role="button"
        tabIndex={0}
        data-cursor="Details"
        aria-label={`Open ${project.title} details`}
        onClick={() => onOpen(project)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          onOpen(project);
        }}
      >
        <ProjectPreviewImage
          project={project}
          eager={eager}
          className="repo-gallery-card__preview"
          placeholderClassName="repo-gallery-card__preview-placeholder"
          observerRootSelector=".carousel-viewport"
        />
        <span className="repo-gallery-card__more" aria-hidden="true">
          Details <ArrowUpRight size={10} />
        </span>
        <div className="repo-gallery-card__status">
          <span>{project.stat}</span>
          <span>{project.year}</span>
        </div>
      </div>

      <div className="repo-gallery-card__body">
        <div className="repo-gallery-card__heading">
          <h3>{project.title}</h3>
          {typeof project.stars === 'number' && project.stars > 0 && (
            <span><Star size={11} aria-hidden="true" /> {project.stars}</span>
          )}
        </div>
        <p>{project.desc}</p>

        <div className="repo-gallery-card__tech">
          {project.tech.slice(0, 3).map((tech) => (
            <span key={tech} className={project.language === tech ? 'is-language' : undefined}>{tech}</span>
          ))}
        </div>

        <div className="repo-gallery-card__actions">
          {project.github && (
            <SpecularButton
              className="repo-gallery-action"
              href={project.github}
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              radius={8}
              tint="#090908"
              tintOpacity={0.62}
              lineColor="#d5b27e"
              baseColor="#403629"
              intensity={0.86}
              shineSize={14}
              shineFade={34}
            >
              <Code2 size={14} aria-hidden="true" /> Source
            </SpecularButton>
          )}
          {project.link && (
            <SpecularButton
              className="repo-gallery-action is-primary"
              href={project.link}
              target="_blank"
              rel="noopener noreferrer"
              size="sm"
              radius={8}
              tint="#d5b27e"
              tintOpacity={0.94}
              textColor="#080807"
              lineColor="#fff0d0"
              baseColor="#755a35"
              intensity={1.05}
              shineSize={14}
              shineFade={34}
            >
              <ExternalLink size={14} aria-hidden="true" /> Live
            </SpecularButton>
          )}
        </div>
      </div>
    </article>
  );
}

export function RepositoryGallery({ projects, loading = false, error = null, onRetry }: RepositoryGalleryProps) {
  const carouselRef = useRef<CarouselHandle>(null);
  const [layout, setLayout] = useState<ResponsiveLayout>(getResponsiveLayout);
  const [activeSlide, setActiveSlide] = useState(0);
  const [selected, setSelected] = useState<Project | null>(null);
  const closePanel = useCallback(() => setSelected(null), []);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const desktopQuery = window.matchMedia('(min-width: 1024px)');
    const tabletQuery = window.matchMedia('(min-width: 640px)');
    const updateLayout = () => setLayout(getResponsiveLayout());
    desktopQuery.addEventListener('change', updateLayout);
    tabletQuery.addEventListener('change', updateLayout);
    return () => {
      desktopQuery.removeEventListener('change', updateLayout);
      tabletQuery.removeEventListener('change', updateLayout);
    };
  }, []);

  useEffect(() => {
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (!document.querySelector('#work.is-active') || document.querySelector('.project-panel')) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], .carousel-region')) return;
      event.preventDefault();
      carouselRef.current?.step(event.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, []);

  const skeletonItems = useMemo(
    () => Array.from({ length: layout.visibleCount }).map((_, index) => (
      <div className="repo-gallery-card repo-gallery-card--loading" key={`skeleton-${index}`} aria-hidden="true" />
    )),
    [layout.visibleCount],
  );

  const projectItems = useMemo(
    () => projects.map((project, index) => (
      <ProjectCard
        key={project.slug}
        project={project}
        eager={index >= activeSlide - 1 && index <= activeSlide + layout.visibleCount}
        onOpen={setSelected}
      />
    )),
    [projects, activeSlide, layout.visibleCount],
  );

  if (!loading && (error || projects.length === 0)) {
    return (
      <div className="repo-gallery-shell">
        <div className="repo-gallery-empty" role="status">
          <strong>GitHub projects could not be loaded.</strong>
          <span>{error ?? 'No public GitHub projects are available right now.'}</span>
          {onRetry && (
            <button type="button" className="repo-gallery-retry" onClick={onRetry}>
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="repo-gallery-shell">
      <Carousel
        ref={carouselRef}
        items={loading ? skeletonItems : projectItems}
        baseWidth="100%"
        visibleCount={layout.visibleCount}
        gap={layout.gap}
        fillHeight
        frame={false}
        plain
        effect="slide"
        autoplay={false}
        loop={false}
        draggable={!loading}
        wheelAxis="both"
        arrows={!loading}
        indicator={loading ? 'none' : 'dots'}
        ariaLabel="GitHub project gallery"
        viewportCursor={loading ? undefined : 'Drag'}
        onChange={setActiveSlide}
        className="repo-carousel"
        controlsClassName="repo-carousel__controls"
      />
      {selected && (
        <Suspense fallback={null}>
          <ProjectPanel key={selected.slug} project={selected} onClosed={closePanel} />
        </Suspense>
      )}
      {!loading && projects.length > layout.visibleCount && (
        <span className="repo-gallery-hint" aria-hidden="true">
          <MoveHorizontal size={13} />
          <span>Click preview for details · Drag or arrows</span>
        </span>
      )}
    </div>
  );
}

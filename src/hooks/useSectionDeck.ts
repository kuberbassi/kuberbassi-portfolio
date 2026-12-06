import { useCallback, useEffect, useRef, useState } from 'react';
import { usePortfolioMotion } from './usePortfolioMotion';
import { emitPortfolioEvent, listenForPortfolioEvent, portfolioEvents } from '../utils/portfolioEvents';

export interface DeckSection {
  id: string;
  label: string;
}

const DECK_MEDIA_QUERY = '(max-width: 1023px), (pointer: coarse)';
const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]';
const INTERACTIVE_SPACE_SELECTOR = 'a[href], button, summary, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"])';
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type TransitionOptions = {
  force?: boolean;
  syncHash?: boolean;
};

export function useSectionDeck(sections: readonly DeckSection[]) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [leavingIndex, setLeavingIndex] = useState<number | null>(null);
  const [deckEnabled, setDeckEnabled] = useState(() => !window.matchMedia(DECK_MEDIA_QUERY).matches);
  const activeIndexRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const wheelDeltaRef = useRef(0);
  const wheelResetRef = useRef(0);
  const leavingTimerRef = useRef(0);
  const animationTimerRef = useRef(0);
  const deckRootRef = useRef<HTMLDivElement>(null);
  const deckSliderRef = useRef<HTMLDivElement>(null);

  usePortfolioMotion({ rootRef: deckRootRef, sliderRef: deckSliderRef, activeIndex, deckEnabled });

  const goToSection = useCallback((index: number, { force = false, syncHash = true }: TransitionOptions = {}) => {
    if (index < 0 || index >= sections.length) return;
    if (index === activeIndexRef.current || (!force && isAnimatingRef.current)) return;

    const section = sections[index];
    if (syncHash && section) {
      window.history.replaceState(null, '', `#${section.id}`);
    }

    isAnimatingRef.current = true;
    wheelDeltaRef.current = 0;
    setLeavingIndex(activeIndexRef.current);
    window.clearTimeout(leavingTimerRef.current);
    window.clearTimeout(animationTimerRef.current);
    leavingTimerRef.current = window.setTimeout(() => setLeavingIndex(null), 1300);
    activeIndexRef.current = index;
    setActiveIndex(index);
    emitPortfolioEvent(portfolioEvents.sectionChange, index);

    animationTimerRef.current = window.setTimeout(() => {
      isAnimatingRef.current = false;
    }, reducedMotion() ? 280 : 1180);
  }, [sections]);

  const navigateToSection = useCallback((index: number) => {
    emitPortfolioEvent(portfolioEvents.navigate, index);
  }, []);

  useEffect(() => () => {
    window.clearTimeout(leavingTimerRef.current);
    window.clearTimeout(animationTimerRef.current);
  }, []);

  useEffect(() => {
    const navigate = (index: number) => {
      const section = sections[index];
      if (!section) return;

      if (deckEnabled) {
        goToSection(index, { force: true, syncHash: true });
        return;
      }

      window.history.replaceState(null, '', `#${section.id}`);
      activeIndexRef.current = index;
      setActiveIndex(index);
      emitPortfolioEvent(portfolioEvents.sectionChange, index);
      document.getElementById(section.id)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
    };

    const removeNavigationListener = listenForPortfolioEvent(portfolioEvents.navigate, navigate);

    const syncFromHash = () => {
      const hashIndex = sections.findIndex(({ id }) => `#${id}` === window.location.hash);
      if (hashIndex >= 0 && hashIndex !== activeIndexRef.current) {
        navigate(hashIndex);
      }
    };

    const initialIndex = sections.findIndex(({ id }) => `#${id}` === window.location.hash);
    if (initialIndex > 0) window.setTimeout(() => navigate(initialIndex), 0);

    window.addEventListener('hashchange', syncFromHash);
    return () => {
      removeNavigationListener();
      window.removeEventListener('hashchange', syncFromHash);
    };
  }, [deckEnabled, goToSection, sections]);

  useEffect(() => {
    emitPortfolioEvent(portfolioEvents.sectionChange, 0);
  }, []);

  useEffect(() => {
    const query = window.matchMedia(DECK_MEDIA_QUERY);
    const updateMode = () => setDeckEnabled(!query.matches);
    query.addEventListener('change', updateMode);
    return () => query.removeEventListener('change', updateMode);
  }, []);

  useEffect(() => {
    if (deckEnabled || !('IntersectionObserver' in window)) return;

    const observedSections = sections
      .map(({ id }, index) => ({ element: document.getElementById(id), index }))
      .filter((entry): entry is { element: HTMLElement; index: number } => Boolean(entry.element));
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      const section = visible
        ? observedSections.find(({ element }) => element === visible.target)
        : undefined;
      if (!section) return;
      activeIndexRef.current = section.index;
      setActiveIndex(section.index);
      emitPortfolioEvent(portfolioEvents.sectionChange, section.index);
    }, { rootMargin: '-28% 0px -52% 0px', threshold: [0, 0.15, 0.35] });

    observedSections.forEach(({ element }) => observer.observe(element));
    return () => observer.disconnect();
  }, [deckEnabled, sections]);

  useEffect(() => {
    const handleWheel = (event: WheelEvent) => {
      if (window.matchMedia(DECK_MEDIA_QUERY).matches || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('.project-orbit, .project-panel')) return;

      const projectBox = target?.closest<HTMLElement>('.kb-projects');
      if (projectBox) {
        const { scrollTop, scrollHeight, clientHeight } = projectBox;
        const atBoundary = (scrollTop === 0 && event.deltaY < 0)
          || (Math.abs(scrollHeight - clientHeight - scrollTop) < 3 && event.deltaY > 0);
        if (!atBoundary) return;
      }

      event.preventDefault();
      if (isAnimatingRef.current) return;
      if (Math.sign(event.deltaY) !== Math.sign(wheelDeltaRef.current)) wheelDeltaRef.current = 0;
      wheelDeltaRef.current += event.deltaY;

      window.clearTimeout(wheelResetRef.current);
      wheelResetRef.current = window.setTimeout(() => { wheelDeltaRef.current = 0; }, 140);
      if (Math.abs(wheelDeltaRef.current) < 55) return;

      const direction = wheelDeltaRef.current > 0 ? 1 : -1;
      wheelDeltaRef.current = 0;
      goToSection(activeIndexRef.current + direction);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (window.matchMedia(DECK_MEDIA_QUERY).matches || event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('.project-panel')) return;

      const target = (event.target instanceof Element ? event.target : document.activeElement) as HTMLElement | null;
      if (target?.closest(EDITABLE_SELECTOR)) return;

      if (event.code === 'Space') {
        if (target?.closest(INTERACTIVE_SPACE_SELECTOR) || target?.closest('.kb-projects, .carousel-region')) return;
        event.preventDefault();
        goToSection(activeIndexRef.current + (event.shiftKey ? -1 : 1));
        return;
      }

      if (['ArrowDown', 'PageDown'].includes(event.code)) {
        event.preventDefault();
        goToSection(activeIndexRef.current + 1);
      } else if (['ArrowUp', 'PageUp'].includes(event.code)) {
        event.preventDefault();
        goToSection(activeIndexRef.current - 1);
      } else if (event.code === 'Home' && !target?.closest('.carousel-region')) {
        event.preventDefault();
        goToSection(0);
      } else if (event.code === 'End' && !target?.closest('.carousel-region')) {
        event.preventDefault();
        goToSection(sections.length - 1);
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(wheelResetRef.current);
    };
  }, [goToSection, sections.length]);

  return { activeIndex, leavingIndex, deckEnabled, goToSection, navigateToSection, deckRootRef, deckSliderRef };
}

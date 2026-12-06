import { useEffect, useState } from 'react';
import { AboutSection } from '../components/sections/portfolio/AboutSection';
import { ContactSection } from '../components/sections/portfolio/ContactSection';
import { HeroSection } from '../components/sections/portfolio/HeroSection';
import { MusicSection } from '../components/sections/portfolio/MusicSection';
import { ToolkitSection } from '../components/sections/portfolio/ToolkitSection';
import { WorkSection } from '../components/sections/portfolio/WorkSection';
import { SectionIndicator } from '../components/ui/SectionIndicator';
import { useSectionDeck } from '../hooks/useSectionDeck';
import { useGitHubProjects } from '../services/githubRepos';
import '../styles/portfolio.css';
import '../styles/responsive.css';

const sections = [
  { id: 'home', label: 'Intro' },
  { id: 'about', label: 'About' },
  { id: 'toolkit', label: 'Toolkit' },
  { id: 'work', label: 'Work' },
  { id: 'music', label: 'Music' },
  { id: 'contact', label: 'Contact' },
] as const;

export default function Home() {
  const {
    activeIndex,
    leavingIndex,
    deckEnabled,
    navigateToSection,
    deckRootRef,
    deckSliderRef,
  } = useSectionDeck(sections);
  const [workMounted, setWorkMounted] = useState(false);
  const { projects, loading, error, retry } = useGitHubProjects(workMounted);

  useEffect(() => {
    if (workMounted) return;

    if (activeIndex === 3) {
      setWorkMounted(true);
      return;
    }

    if (deckEnabled && activeIndex === 2) {
      const idleWindow = window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
        cancelIdleCallback?: (handle: number) => void;
      };
      if (idleWindow.requestIdleCallback) {
        const handle = idleWindow.requestIdleCallback(() => setWorkMounted(true), { timeout: 900 });
        return () => idleWindow.cancelIdleCallback?.(handle);
      }
      const timer = window.setTimeout(() => setWorkMounted(true), 450);
      return () => window.clearTimeout(timer);
    }

    if (!deckEnabled && typeof IntersectionObserver !== 'undefined') {
      const workEl = document.getElementById('work');
      if (!workEl) return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          setWorkMounted(true);
          observer.disconnect();
        },
        { rootMargin: '500px 0px' },
      );
      observer.observe(workEl);
      return () => observer.disconnect();
    }
  }, [activeIndex, deckEnabled, workMounted]);

  return (
    <div className="blago-deck-container" ref={deckRootRef}>
      <div className="portfolio-load-curtain" aria-hidden="true" />
      <SectionIndicator sections={sections} activeIndex={activeIndex} onSelectSection={navigateToSection} />
      <div className="blago-deck-slider" ref={deckSliderRef}>
        <HeroSection activeIndex={activeIndex} leavingIndex={leavingIndex} deckEnabled={deckEnabled} />
        <AboutSection activeIndex={activeIndex} leavingIndex={leavingIndex} deckEnabled={deckEnabled} />
        <ToolkitSection activeIndex={activeIndex} leavingIndex={leavingIndex} deckEnabled={deckEnabled} />
        <WorkSection
          activeIndex={activeIndex}
          deckEnabled={deckEnabled}
          mounted={workMounted}
          projects={projects}
          loading={loading}
          error={error}
          onRetry={retry}
        />
        <MusicSection activeIndex={activeIndex} leavingIndex={leavingIndex} deckEnabled={deckEnabled} />
        <ContactSection activeIndex={activeIndex} deckEnabled={deckEnabled} />
      </div>
    </div>
  );
}

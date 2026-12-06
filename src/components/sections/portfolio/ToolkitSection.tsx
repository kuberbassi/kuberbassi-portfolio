import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { PortfolioSlide } from './PortfolioSlide';

const SkillObservatory = lazy(() =>
  import('../SkillObservatory').then(({ SkillObservatory: Component }) => ({ default: Component })),
);

export function ToolkitSection({ activeIndex, leavingIndex, deckEnabled }: {
  activeIndex: number;
  leavingIndex: number | null;
  deckEnabled: boolean;
}) {
  const active = activeIndex === 2;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(() => !deckEnabled || activeIndex >= 1);

  useEffect(() => {
    if (mounted) return;
    if (deckEnabled) {
      if (activeIndex >= 1 || leavingIndex === 2) setMounted(true);
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      setMounted(true);
      return;
    }
    const node = wrapRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setMounted(true);
        observer.disconnect();
      },
      { rootMargin: '500px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [activeIndex, deckEnabled, leavingIndex, mounted]);

  return (
    <PortfolioSlide id="toolkit" index={2} activeIndex={activeIndex} deckEnabled={deckEnabled}>
      <div className="kb-section kb-arsenal kb-toolkit-layout" ref={wrapRef}>
        <div className="kb-toolkit-intro"><p className="kb-label">Toolkit</p><h2>A considered<br /><i>toolkit.</i></h2></div>
        {mounted && (
          <Suspense fallback={<div className="tech-wall tech-wall--loading" aria-hidden="true" />}>
            <SkillObservatory active={active} />
          </Suspense>
        )}
      </div>
    </PortfolioSlide>
  );
}

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { emitPortfolioEvent, portfolioEvents } from '../utils/portfolioEvents';

gsap.registerPlugin(ScrollTrigger);

type MotionStep = {
  selector: string;
  at: number;
  duration?: number;
  stagger?: number;
  x?: number;
  y?: number;
  scale?: number;
  ease?: string;
};

const sectionMotion: Record<string, MotionStep[]> = {
  home: [
    { selector: '.kb-art', at: 0.34, duration: 0.68, y: 14, ease: 'expo.out' },
    { selector: '.kb-hero-copy h1', at: 0.38, duration: 0.78, y: 18, ease: 'expo.out' },
    { selector: '.kb-hero-copy h1 i', at: 0.5, duration: 0.6, y: 8, ease: 'power3.out' },
    { selector: '.kb-hero-intro', at: 0.54, duration: 0.58, y: 10, ease: 'power3.out' },
    { selector: '.kb-circle', at: 0.58, duration: 0.56, scale: 0.88, y: 8, ease: 'expo.out' },
    { selector: '.kb-meta', at: 0.56, duration: 0.54, y: 8, ease: 'power3.out' },
  ],
  about: [
    { selector: '.kb-label', at: 0.36, duration: 0.54, y: 8, ease: 'expo.out' },
    { selector: 'h2', at: 0.42, duration: 0.76, y: 20, ease: 'expo.out' },
    { selector: 'h2 i', at: 0.54, duration: 0.58, y: 8, ease: 'power3.out' },
    { selector: '.kb-about-statement', at: 0.56, duration: 0.66, y: 12, ease: 'power3.out' },
    { selector: '.kb-marquee-viewport', at: 0.62, duration: 0.68, x: -24, ease: 'expo.out' },
    { selector: '.principle-velocity', at: 0.68, duration: 0.68, x: 24, ease: 'expo.out' },
  ],
  toolkit: [
    { selector: '.kb-label', at: 0.36, duration: 0.54, y: 8, ease: 'expo.out' },
    { selector: 'h2', at: 0.42, duration: 0.76, y: 20, ease: 'expo.out' },
    { selector: 'h2 i', at: 0.54, duration: 0.58, y: 8, ease: 'power3.out' },
    { selector: '.tech-wall', at: 0.54, duration: 0.5, ease: 'power2.out' },
    { selector: '.tech-wall__rail:nth-child(1)', at: 0.56, duration: 0.72, x: 32, ease: 'expo.out' },
    { selector: '.tech-wall__rail:nth-child(2)', at: 0.62, duration: 0.72, x: -32, ease: 'expo.out' },
    { selector: '.tech-wall__rail:nth-child(3)', at: 0.68, duration: 0.72, x: 32, ease: 'expo.out' },
  ],
  work: [
    { selector: '.kb-label', at: 0.36, duration: 0.54, y: 8, ease: 'expo.out' },
    { selector: 'h2', at: 0.42, duration: 0.76, y: 20, ease: 'expo.out' },
    { selector: 'h2 i', at: 0.54, duration: 0.58, y: 8, ease: 'power3.out' },
    { selector: '.kb-work-intro', at: 0.56, duration: 0.6, y: 10, ease: 'power3.out' },
    { selector: '.kb-work-orgs > span, .kb-work-org-link', at: 0.62, duration: 0.56, stagger: 0.055, scale: 0.94, y: 8, ease: 'expo.out' },
    { selector: '.project-orbit', at: 0.58, duration: 0.62, y: 12, ease: 'expo.out' },
    // Only the cards visible on entry need choreography. Animating every
    // off-screen repository forces unnecessary layout/compositing work.
    { selector: '.repo-carousel .carousel-slide:nth-child(-n+3) .repo-gallery-card', at: 0.66, duration: 0.68, stagger: 0.07, x: 26, scale: 0.96, ease: 'expo.out' },
    { selector: '.repo-gallery-hint, .repo-carousel__controls', at: 0.78, duration: 0.48, stagger: 0.05, y: 8, ease: 'power3.out' },
  ],
  music: [
    { selector: '.kb-label', at: 0.36, duration: 0.54, y: 8, ease: 'expo.out' },
    { selector: 'h2', at: 0.42, duration: 0.76, y: 20, ease: 'expo.out' },
    { selector: 'h2 i', at: 0.54, duration: 0.58, y: 8, ease: 'power3.out' },
    { selector: '.kb-music-intro', at: 0.56, duration: 0.6, y: 10, ease: 'power3.out' },
    { selector: '.kb-spotify-shell', at: 0.6, duration: 0.7, y: 16, scale: 0.97, ease: 'expo.out' },
    { selector: '.kb-music-platform', at: 0.68, duration: 0.58, stagger: 0.045, y: 12, scale: 0.96, ease: 'expo.out' },
  ],
  contact: [
    { selector: '.kb-label', at: 0.36, duration: 0.54, y: 8, ease: 'expo.out' },
    { selector: 'h2', at: 0.42, duration: 0.76, y: 20, ease: 'expo.out' },
    { selector: 'h2 i', at: 0.54, duration: 0.58, y: 8, ease: 'power3.out' },
    { selector: '.kb-contact-intro', at: 0.58, duration: 0.58, y: 10, ease: 'power3.out' },
    { selector: '.kb-contact-actions > *', at: 0.64, duration: 0.58, stagger: 0.06, scale: 0.94, y: 12, ease: 'expo.out' },
    { selector: '.portfolio-footer', at: 0.72, duration: 0.58, y: 14, ease: 'expo.out' },
    { selector: '.footer-social-link', at: 0.76, duration: 0.48, stagger: 0.04, y: 8, ease: 'power3.out' },
  ],
};

const getPlanTargets = (section: HTMLElement, plan: MotionStep[]) => {
  const seen = new Set<Element>();
  return plan.flatMap(({ selector }) =>
    gsap.utils.toArray<HTMLElement>(selector, section).filter((element) => {
      if (seen.has(element)) return false;
      seen.add(element);
      return true;
    }),
  );
};

type MotionOptions = {
  rootRef: RefObject<HTMLDivElement | null>;
  sliderRef: RefObject<HTMLDivElement | null>;
  activeIndex: number;
  deckEnabled: boolean;
};

export function usePortfolioMotion({ rootRef, sliderRef, activeIndex, deckEnabled }: MotionOptions) {
  const previousIndex = useRef(activeIndex);
  const initialPlayed = useRef(false);
  const revealedScrollSections = useRef(new Set<string>(['home']));

  useLayoutEffect(() => {
    const root = rootRef.current;
    const slider = sliderRef.current;
    if (!root || !slider) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const terrain = document.querySelector<HTMLElement>('.topographic-background');
    const terrainMiddle = document.querySelector<HTMLElement>('.topographic-background__layer--middle');
    const nav = document.querySelector<HTMLElement>('.portfolio-nav-wrap');
    const curtain = root.querySelector<HTMLElement>('.portfolio-load-curtain');
    let cleanupSection: HTMLElement | null = null;
    let cleanupPlan: MotionStep[] = [];
    let introTweenedInThisEffect = false;
    let introCompleted = false;
    root.classList.add('motion-ready');

    const context = gsap.context(() => {
      if (!deckEnabled) {
        gsap.set(slider, { clearProps: 'transform' });
        const sections = gsap.utils.toArray<HTMLElement>('.blago-slide');
        sections.forEach((section) => {
          gsap.set(section, { autoAlpha: 1, clearProps: 'transform,opacity,visibility' });
          gsap.set(Array.from(section.children), { clearProps: 'transform,willChange' });
          // Do NOT clear plan targets here — child components (e.g. BlurText) manage
          // their own opacity/transform state via IntersectionObserver animations.
        });

        if (!initialPlayed.current) {
          introTweenedInThisEffect = true;
          initialPlayed.current = true;
          const homeSection = root.querySelector<HTMLElement>('#home');
          cleanupSection = homeSection;
          cleanupPlan = sectionMotion.home ?? [];
          const heading = homeSection?.querySelector('h1');
          const italic = homeSection?.querySelector('h1 i');
          const support = homeSection?.querySelectorAll('.kb-circle, .kb-meta');
          const introTl = gsap.timeline({
            defaults: { overwrite: 'auto' },
            onComplete: () => {
              introCompleted = true;
            },
          });
          if (curtain) {
            introTl.fromTo(curtain, { autoAlpha: 1 }, { autoAlpha: 0, duration: reduced ? 0.16 : 0.34, ease: 'power2.out' }, 0);
          }
          if (terrain) {
            introTl.fromTo(terrain, { autoAlpha: 0 }, { autoAlpha: 1, duration: reduced ? 0.2 : 0.58, ease: 'power2.out' }, 0);
          }
          if (nav) {
            introTl.fromTo(
              nav,
              { autoAlpha: 0, y: reduced ? 0 : -8 },
              { autoAlpha: 1, y: 0, duration: reduced ? 0.2 : 0.48, ease: 'power3.out', clearProps: 'transform,opacity,visibility' },
              0.04,
            );
          }
          if (heading) {
            introTl.fromTo(
              heading,
              { autoAlpha: 0, y: reduced ? 0 : 14 },
              { autoAlpha: 1, y: 0, duration: reduced ? 0.2 : 0.62, ease: 'expo.out', clearProps: 'transform,opacity,visibility,willChange' },
              0.08,
            );
          }
          if (italic) {
            introTl.fromTo(
              italic,
              { autoAlpha: 0, y: reduced ? 0 : 8 },
              { autoAlpha: 1, y: 0, duration: reduced ? 0.18 : 0.5, ease: 'power3.out', clearProps: 'transform,opacity,visibility,willChange' },
              0.2,
            );
          }
          if (support?.length) {
            introTl.fromTo(
              support,
              { autoAlpha: 0, y: reduced ? 0 : 10 },
              { autoAlpha: 1, y: 0, duration: reduced ? 0.2 : 0.52, stagger: reduced ? 0 : 0.05, ease: 'power3.out', clearProps: 'transform,opacity,visibility,willChange' },
              0.22,
            );
          }
        }
        return;
      }

      const nextSection = root.querySelector<HTMLElement>(`.blago-slide:nth-child(${activeIndex + 1})`);
      const oldSection = root.querySelector<HTMLElement>(`.blago-slide:nth-child(${previousIndex.current + 1})`);
      if (!nextSection) return;

      const nextPlan = sectionMotion[nextSection.id] ?? [];
      const oldPlan = oldSection ? sectionMotion[oldSection.id] ?? [] : [];
      cleanupSection = nextSection;
      cleanupPlan = nextPlan;

      if (!initialPlayed.current) {
        introTweenedInThisEffect = true;
        initialPlayed.current = true;

        if (activeIndex === 0) {
          const logo = nextSection.querySelector('.kb-art');
          const heading = nextSection.querySelector('h1');
          const italic = nextSection.querySelector('h1 i');
          const circle = nextSection.querySelector('.kb-circle');
          const support = nextSection.querySelectorAll('.kb-hero-intro, .kb-meta');
          const timeline = gsap.timeline({
            defaults: { overwrite: 'auto' },
            onComplete: () => {
              introCompleted = true;
            },
          });
          timeline.set(slider, { y: '0dvh' });
          timeline.set(nextSection, { autoAlpha: 1 });
          timeline.set(Array.from(nextSection.children), { autoAlpha: 1, y: 0 });
          if (curtain) {
            timeline.fromTo(curtain, { autoAlpha: 1 }, { autoAlpha: 0, duration: reduced ? 0.16 : 0.36, ease: 'power2.out' }, 0);
          }
          if (terrain) {
            timeline.fromTo(
              terrain,
              { autoAlpha: 0, scale: reduced ? 1 : 1.025 },
              { autoAlpha: 1, scale: 1, duration: reduced ? 0.2 : 0.85, ease: 'expo.out', clearProps: 'transform' },
              0,
            );
          }
          if (nav) {
            timeline.fromTo(
              nav,
              { autoAlpha: 0, y: reduced ? 0 : -10 },
              { autoAlpha: 1, y: 0, duration: reduced ? 0.2 : 0.56, ease: 'expo.out', clearProps: 'transform,opacity,visibility' },
              0.05,
            );
          }
          if (logo) {
            // Keep container unstretched; LogoThreeScene crystallizes each 3D stroke natively in WebGL.
            timeline.set(logo, { clearProps: 'transform,opacity,visibility' }, 0);
          }
          if (heading) {
            timeline.fromTo(
              heading,
              { autoAlpha: 0, y: reduced ? 0 : 18 },
              { autoAlpha: 1, y: 0, duration: reduced ? 0.22 : 0.78, ease: 'expo.out', clearProps: 'transform,opacity,visibility,willChange' },
              0.08,
            );
          }
          if (italic) {
            timeline.fromTo(
              italic,
              { autoAlpha: 0, y: reduced ? 0 : 8 },
              { autoAlpha: 1, y: 0, duration: reduced ? 0.18 : 0.6, ease: 'power3.out', clearProps: 'transform,opacity,visibility,willChange' },
              0.2,
            );
          }
          if (circle) {
            timeline.fromTo(
              circle,
              { autoAlpha: 0, scale: reduced ? 1 : 0.88, y: reduced ? 0 : 8 },
              { autoAlpha: 1, scale: 1, y: 0, duration: reduced ? 0.2 : 0.56, ease: 'expo.out', clearProps: 'transform,opacity,visibility,willChange' },
              0.28,
            );
          }
          if (support.length) {
            timeline.fromTo(
              support,
              { autoAlpha: 0, y: reduced ? 0 : 10 },
              { autoAlpha: 1, y: 0, duration: reduced ? 0.2 : 0.54, stagger: reduced ? 0 : 0.05, ease: 'power3.out', clearProps: 'transform,opacity,visibility,willChange' },
              0.24,
            );
          }
          previousIndex.current = activeIndex;
          return;
        }
        introCompleted = true;
      }

      if (!deckEnabled) {
        gsap.set(slider, { clearProps: 'transform' });
        const sections = gsap.utils.toArray<HTMLElement>('.blago-slide');
        sections.forEach((section) => {
          gsap.set(section, { autoAlpha: 1, clearProps: 'transform,opacity,visibility' });
          gsap.set(Array.from(section.children), { clearProps: 'transform,willChange' });
          // Do NOT clear plan targets here — child components (e.g. BlurText) manage
          // their own opacity/transform state via IntersectionObserver animations.
        });
        return;
      }

      const direction = activeIndex >= previousIndex.current ? 1 : -1;
      const timeline = gsap.timeline({
        defaults: { overwrite: 'auto' },
        onStart: () => emitPortfolioEvent(portfolioEvents.transitionStart),
        onComplete: () => emitPortfolioEvent(portfolioEvents.transitionEnd),
      });

      if (oldSection && oldSection !== nextSection) {
        const exitTargets = getPlanTargets(oldSection, oldPlan).reverse();
        if (exitTargets.length) timeline.to(exitTargets, {
          autoAlpha: reduced ? 0 : 0.08,
          y: reduced ? 0 : -14 * direction,
          duration: reduced ? 0.18 : 0.36,
          stagger: reduced ? 0 : 0.02,
          ease: 'power2.in',
          willChange: 'transform,opacity',
        }, 0);
      }
      timeline
        .set(nextSection.children, { autoAlpha: 1, y: 0 }, 0)
        .to(slider, {
          y: `${-activeIndex * 100}dvh`,
          duration: reduced ? 0.24 : 0.96,
          ease: 'power3.inOut',
        }, reduced ? 0 : 0.08);

      nextPlan.forEach((step) => {
        const targets = gsap.utils.toArray<HTMLElement>(step.selector, nextSection);
        if (!targets.length) return;
        timeline.fromTo(targets, {
          autoAlpha: 0,
          x: reduced ? 0 : step.x ?? 0,
          y: reduced ? 0 : step.y ?? 16,
          scale: reduced ? 1 : step.scale ?? 1,
          willChange: 'transform,opacity',
        }, {
          autoAlpha: 1,
          x: 0,
          y: 0,
          scale: 1,
          duration: reduced ? 0.22 : step.duration ?? 0.64,
          stagger: reduced ? 0 : step.stagger ?? 0,
          ease: step.ease ?? 'expo.out',
          clearProps: 'transform,opacity,visibility,willChange',
        }, reduced ? Math.min(step.at * 0.35, 0.14) : step.at);
      });

      const oldTargets = oldSection ? getPlanTargets(oldSection, oldPlan) : [];
      if (oldTargets.length) timeline.set(oldTargets, { clearProps: 'willChange' });

      previousIndex.current = activeIndex;
    }, root);

    return () => {
      if (introTweenedInThisEffect && !introCompleted && activeIndex === 0) {
        // React StrictMode double-invokes layout effects in dev; allow the real mount to replay cleanly.
        initialPlayed.current = false;
        context.revert();
      } else {
        context.kill(false);
        if (cleanupSection) {
          const activeTargets = getPlanTargets(cleanupSection, cleanupPlan);
          if (activeTargets.length) {
            gsap.set(activeTargets, {
              autoAlpha: 1,
              x: 0,
              y: 0,
              scale: 1,
              clearProps: 'transform,opacity,visibility,filter,willChange',
            });
          }
          gsap.set(Array.from(cleanupSection.children), {
            autoAlpha: 1,
            y: 0,
            clearProps: 'transform,opacity,visibility,willChange',
          });
        }
      }
      if (curtain && (!introTweenedInThisEffect || introCompleted || activeIndex !== 0)) {
        gsap.set(curtain, { autoAlpha: 0 });
      }
      if (nav) gsap.set(nav, { autoAlpha: 1, clearProps: 'transform,opacity,visibility' });
      if (terrain) gsap.set(terrain, { autoAlpha: 1, clearProps: 'transform,opacity,visibility' });
      if (terrainMiddle) gsap.set(terrainMiddle, { x: 0, y: 0, clearProps: 'transform' });
      emitPortfolioEvent(portfolioEvents.transitionEnd);
    };
  }, [activeIndex, deckEnabled, rootRef, sliderRef]);

  useEffect(() => {
    if (deckEnabled || typeof IntersectionObserver === 'undefined') return;
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const sections = gsap.utils.toArray<HTMLElement>('.blago-slide:not(#home)', root);
    const contexts: gsap.Context[] = [];
    const revealed = revealedScrollSections.current;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const section = entry.target as HTMLElement;
        const id = section.id;
        observer.unobserve(section);
        if (!id || revealed.has(id)) return;
        revealed.add(id);

        const plan = sectionMotion[id];
        if (!plan?.length) return;
        const baseAt = plan[0].at ?? 0.36;

        const ctx = gsap.context(() => {
          const tl = gsap.timeline({ defaults: { overwrite: 'auto' } });
          plan.forEach((step) => {
            if (step.selector === '.tech-wall') return;
            const targets = gsap.utils.toArray<HTMLElement>(step.selector, section)
              .filter((el) => !el.classList.contains('blur-text'));
            if (!targets.length) return;
            tl.fromTo(
              targets,
              {
                autoAlpha: 0,
                x: step.x ?? 0,
                y: step.y ?? 14,
                scale: step.scale ?? 1,
                willChange: 'transform,opacity',
              },
              {
                autoAlpha: 1,
                x: 0,
                y: 0,
                scale: 1,
                duration: Math.min(0.68, (step.duration ?? 0.58) * 0.9),
                stagger: step.stagger ?? 0,
                ease: step.ease ?? 'expo.out',
                clearProps: 'transform,opacity,visibility,willChange',
              },
              Math.max(0, (step.at - baseAt) * 0.8),
            );
          });
        }, section);
        contexts.push(ctx);
      });
    }, { threshold: 0.14 });

    sections.forEach((section) => {
      if (!revealed.has(section.id)) observer.observe(section);
    });

    return () => {
      observer.disconnect();
      contexts.forEach((ctx) => ctx.revert());
    };
  }, [deckEnabled, rootRef]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) gsap.globalTimeline.pause();
      else gsap.globalTimeline.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
}

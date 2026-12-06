// @vitest-environment jsdom

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { Navbar } from '../../layout/Navbar';
import { listenForPortfolioEvent, portfolioEvents } from '../../../utils/portfolioEvents';
import { PortfolioSlide } from './PortfolioSlide';

afterEach(cleanup);

describe('portfolio structure and navigation', () => {
  it('makes inactive desktop slides unavailable to assistive and keyboard navigation', () => {
    const { container } = render(
      <PortfolioSlide id="about" index={1} activeIndex={0} deckEnabled>
        <button>Hidden action</button>
      </PortfolioSlide>,
    );
    const section = container.querySelector('section');
    expect(section?.getAttribute('aria-hidden')).toBe('true');
    expect(section?.hasAttribute('inert')).toBe(true);
  });

  it('keeps native mobile sections available', () => {
    const { container } = render(
      <PortfolioSlide id="about" index={1} activeIndex={0} deckEnabled={false}>
        <p>About content</p>
      </PortfolioSlide>,
    );
    const section = container.querySelector('section');
    expect(section?.getAttribute('aria-hidden')).toBe('false');
    expect(section?.hasAttribute('inert')).toBe(false);
  });

  it('emits the typed section request when a navigation link is clicked', () => {
    let requestedIndex = -1;
    const removeListener = listenForPortfolioEvent(
      portfolioEvents.navigate,
      (index) => { requestedIndex = index; },
    );
    render(<Navbar />);
    fireEvent.click(screen.getByRole('link', { name: 'About' }));
    removeListener();
    expect(requestedIndex).toBe(1);
  });

  it('has no automatically detectable accessibility violations in the main navigation', async () => {
    const { container } = render(<Navbar />);
    const result = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(result.violations).toEqual([]);
  });

  it('recovers cleanly under React.StrictMode during landing motion without leaving inline blur or hidden heading', async () => {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));
    const { usePortfolioMotion } = await import('../../../hooks/usePortfolioMotion');

    function StrictMotionHarness() {
      const rootRef = React.useRef<HTMLDivElement>(null);
      const sliderRef = React.useRef<HTMLDivElement>(null);
      usePortfolioMotion({ rootRef, sliderRef, activeIndex: 0, deckEnabled: true });
      return (
        <div ref={rootRef} className="blago-deck-container">
          <div className="portfolio-load-curtain" />
          <div ref={sliderRef} className="blago-deck-slider">
            <section id="home" className="blago-slide is-active">
              <div className="kb-hero">
                <div className="kb-art" />
                <div className="kb-hero-copy">
                  <h1>Headline <i>effortless.</i></h1>
                </div>
              </div>
            </section>
          </div>
        </div>
      );
    }

    const { container } = render(
      <React.StrictMode>
        <StrictMotionHarness />
      </React.StrictMode>,
    );
    const heading = container.querySelector('h1');
    expect(heading?.style.filter).toBe('');
    vi.unstubAllGlobals();
  });
});

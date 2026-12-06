// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import type { Project } from '../../types';
import { RepositoryGallery } from './RepositoryGallery';

const sampleProjects: Project[] = [
  {
    title: 'Project Alpha',
    slug: 'project-alpha',
    desc: 'First fullstack experiment.',
    tech: ['TypeScript', 'React', 'Vite'],
    stars: 12,
    link: 'https://alpha.example.com',
    github: 'https://github.com/kuberbassi/project-alpha',
    stat: 'LIVE',
    featured: true,
    category: 'fullstack',
    year: '2026',
  },
  {
    title: 'Project Beta',
    slug: 'project-beta',
    desc: 'Second AI workflow system.',
    tech: ['Python', 'FastAPI'],
    stars: 8,
    link: 'https://beta.example.com',
    github: 'https://github.com/kuberbassi/project-beta',
    stat: 'LIVE',
    featured: true,
    category: 'ai',
    year: '2026',
  },
  {
    title: 'Project Gamma',
    slug: 'project-gamma',
    desc: 'Third open-source CLI tool.',
    tech: ['Rust'],
    github: 'https://github.com/kuberbassi/project-gamma',
    stat: 'SOURCE',
    featured: true,
    category: 'tools',
    year: '2025',
  },
  {
    title: 'Project Delta',
    slug: 'project-delta',
    desc: 'Fourth systems library.',
    tech: ['Go', 'Docker'],
    github: 'https://github.com/kuberbassi/project-delta',
    stat: 'SOURCE',
    featured: false,
    category: 'systems',
    year: '2025',
  },
];

function mockViewport(width: number) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => {
      let matches = false;
      if (query.includes('min-width: 1024px')) matches = width >= 1024;
      else if (query.includes('min-width: 640px')) matches = width >= 640;
      else if (query.includes('prefers-reduced-motion')) matches = true;
      return {
        matches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    }),
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('RepositoryGallery Carousel', () => {
  it('shows three equal-sized cards as current on desktop and supports button & keyboard navigation', () => {
    mockViewport(1280);
    const { container } = render(<RepositoryGallery projects={sampleProjects} />);

    const carouselContainer = container.querySelector<HTMLElement>('.carousel-container');
    expect(carouselContainer?.style.width).toBe('100%');
    expect(carouselContainer?.style.maxWidth).toBe('');

    const slides = Array.from(container.querySelectorAll<HTMLElement>('.carousel-slide'));
    expect(slides).toHaveLength(4);
    expect(slides.filter((el) => el.dataset.current === 'true')).toHaveLength(3);

    const widths = new Set(slides.map((el) => el.style.width));
    expect(widths.size).toBe(1);

    const prevBtn = screen.getByRole('button', { name: 'Previous slide' });
    const nextBtn = screen.getByRole('button', { name: 'Next slide' });
    expect((prevBtn as HTMLButtonElement).disabled).toBe(true);
    expect((nextBtn as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(nextBtn);
    expect((prevBtn as HTMLButtonElement).disabled).toBe(false);
    expect((nextBtn as HTMLButtonElement).disabled).toBe(true);
    expect(slides[0].dataset.current).toBeUndefined();
    expect(slides[1].dataset.current).toBe('true');
    expect(slides[2].dataset.current).toBe('true');
    expect(slides[3].dataset.current).toBe('true');

    const region = screen.getByRole('region', { name: 'GitHub project gallery' });
    fireEvent.keyDown(region, { key: 'ArrowLeft' });
    expect((prevBtn as HTMLButtonElement).disabled).toBe(true);
    expect(slides[0].dataset.current).toBe('true');
  });

  it('shows two current cards on tablet and one on mobile', () => {
    mockViewport(800);
    const { container, unmount } = render(<RepositoryGallery projects={sampleProjects} />);
    let current = container.querySelectorAll('.carousel-slide[data-current="true"]');
    expect(current).toHaveLength(2);
    unmount();

    mockViewport(375);
    const mobileRender = render(<RepositoryGallery projects={sampleProjects} />);
    current = mobileRender.container.querySelectorAll('.carousel-slide[data-current="true"]');
    expect(current).toHaveLength(1);
    const mobileViewport = mobileRender.container.querySelector<HTMLElement>('.carousel-viewport');
    const firstSlide = mobileRender.container.querySelector<HTMLElement>('.carousel-slide');
    expect(mobileViewport?.style.marginInline).toBe('');
    expect(firstSlide?.style.left).toBe('0px');
  });

  it('renders visible Source and Live links, supports wheel navigation, and has no accessibility violations', async () => {
    mockViewport(1280);
    const { container } = render(<RepositoryGallery projects={sampleProjects} />);

    // Initially 3 cards are visible on desktop (slides 0, 1, 2); slide 3 is hidden off-screen
    expect(screen.getAllByRole('link', { name: /Source/i })).toHaveLength(3);
    expect(screen.getAllByRole('link', { name: /Live/i })).toHaveLength(2);

    const viewport = container.querySelector<HTMLElement>('.carousel-viewport');
    expect(viewport).not.toBeNull();
    fireEvent.wheel(viewport!, { deltaX: 300, deltaY: 0 });
    expect(screen.getByRole('button', { name: 'Next slide' }).hasAttribute('disabled')).toBe(true);

    // After scrolling to the end, slides 1, 2, 3 are visible (Beta has Live, Gamma & Delta have Source)
    expect(screen.getAllByRole('link', { name: /Source/i })).toHaveLength(3);
    expect(screen.getAllByRole('link', { name: /Live/i })).toHaveLength(1);

    const result = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(result.violations).toEqual([]);
  });

  it('shows a retry action when loading repositories fails', () => {
    mockViewport(1280);
    const onRetry = vi.fn();
    render(<RepositoryGallery projects={[]} error="Rate limit reached" onRetry={onRetry} />);

    expect(screen.getByText('Rate limit reached')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

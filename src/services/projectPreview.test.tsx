// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Project } from '../types';
import {
  clearPreviewCache,
  getPreviewCacheKey,
  getPreviewCandidates,
  getPreviewVersionKey,
  setPreviewManifestForTests,
} from './previewUrls';
import { ProjectPreviewImage } from './projectPreview';

const baseProject: Project = {
  title: 'Demo App',
  slug: 'demo-app',
  desc: 'Sample live project.',
  tech: ['TypeScript'],
  link: 'https://demo.example.com',
  github: 'https://github.com/kuberbassi/demo-app',
  stat: 'LIVE',
  featured: true,
  category: 'fullstack',
  year: '2026',
  updatedAt: '2026-12-20T14:30:00Z',
};

afterEach(() => {
  cleanup();
  clearPreviewCache();
  setPreviewManifestForTests(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('projectPreview', () => {
  it('derives version and cache keys from updatedAt instead of a static version', () => {
    expect(getPreviewVersionKey(baseProject)).toBe('20261220-14');
    expect(getPreviewCacheKey(baseProject)).toBe('demo-app::20261220-14');

    const updated = { ...baseProject, updatedAt: '2026-12-21T09:15:00Z' };
    expect(getPreviewVersionKey(updated)).toBe('20261221-09');
    expect(getPreviewCacheKey(updated)).not.toBe(getPreviewCacheKey(baseProject));

    const withoutTimestamp = { ...baseProject, updatedAt: undefined };
    expect(getPreviewVersionKey(withoutTimestamp, new Date('2026-12-28T05:00:00Z'))).toBe('20261228');
  });

  it('uses /og-image.jpg as fallback and prefers manifest capture for the portfolio itself', () => {
    const portfolio: Project = {
      ...baseProject,
      slug: 'kuberbassi-portfolio',
      link: 'https://www.kuberbassi.com',
    };
    const withoutManifest = getPreviewCandidates(portfolio);
    expect(withoutManifest[0]).toBe('/og-image.jpg');
    expect(withoutManifest[1]).toContain('opengraph.githubassets.com/1/kuberbassi/demo-app');

    const withManifest = getPreviewCandidates(portfolio, new Date('2026-12-28T00:00:00Z'), {
      'kuberbassi-portfolio': {
        url: '/previews/kuberbassi-portfolio.webp',
        updatedAt: '2026-12-28T02:00:00Z',
      },
    });
    expect(withManifest[0]).toBe('/previews/kuberbassi-portfolio.webp?v=2026-12-28T02%3A00%3A00Z');
    expect(withManifest[1]).toBe('/og-image.jpg');
  });

  it('prioritizes pre-captured manifest screenshots ahead of external proxies', () => {
    const candidates = getPreviewCandidates(baseProject, new Date('2026-12-28T00:00:00Z'), {
      'demo-app': {
        url: '/previews/demo-app.webp',
        updatedAt: '2026-12-20T14:30:00Z',
      },
    });
    expect(candidates[0]).toBe('/previews/demo-app.webp?v=2026-12-20T14%3A30%3A00Z');
    expect(candidates[1]).toContain('api.microlink.io');
    expect(candidates[2]).toContain('s.wordpress.com/mshots/v1/');
    expect(candidates[3]).toContain('opengraph.githubassets.com/1/kuberbassi/demo-app');
  });

  it('builds a timing-aware fallback chain: Microlink -> versioned mShots -> GitHub OG', () => {
    const candidates = getPreviewCandidates(baseProject);
    expect(candidates).toHaveLength(3);
    expect(candidates[0]).toContain('api.microlink.io');
    expect(candidates[0]).toContain('waitUntil=networkidle0');
    expect(candidates[0]).toContain('waitForTimeout=3500');
    expect(candidates[0]).toContain('v=20261220-14');
    expect(candidates[1]).toContain('s.wordpress.com/mshots/v1/');
    expect(candidates[1]).toContain('v=20261220-14');
    expect(candidates[2]).toContain('opengraph.githubassets.com/1/kuberbassi/demo-app');
  });

  it('advances from Microlink error to mShots, rejects small placeholders, retries, and falls back cleanly', () => {
    vi.useFakeTimers();
    setPreviewManifestForTests({});
    const { container } = render(<ProjectPreviewImage project={baseProject} eager />);
    const img = screen.getByRole('img', { name: 'Demo App project preview' }) as HTMLImageElement;

    // Candidate 0: Microlink fails (e.g. 429 rate limit)
    expect(img.src).toContain('api.microlink.io');
    fireEvent.error(img);

    // Candidate 1: mShots returns a 400x300 "Generating preview..." placeholder
    expect(img.src).toContain('s.wordpress.com/mshots/v1/');
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 400 });
    fireEvent.load(img);
    expect(container.firstElementChild?.classList.contains('is-loaded')).toBe(false);

    // Retry 1 fires after 2500ms with &r=1
    act(() => { vi.advanceTimersByTime(2500); });
    expect(img.src).toContain('&r=1');
    fireEvent.load(img);

    // Retry 2 fires after 5000ms with &r=2
    act(() => { vi.advanceTimersByTime(5000); });
    expect(img.src).toContain('&r=2');
    fireEvent.load(img);

    // Retry 3 fires after 8500ms with &r=3
    act(() => { vi.advanceTimersByTime(8500); });
    expect(img.src).toContain('&r=3');
    fireEvent.load(img);

    // After exhausting retries, advances to GitHub OpenGraph fallback
    expect(img.src).toContain('opengraph.githubassets.com/1/kuberbassi/demo-app');
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 1200 });
    fireEvent.load(img);
    expect(container.firstElementChild?.classList.contains('is-loaded')).toBe(true);
  });

  it('caches verified high-res previews and invalidates when updatedAt changes', () => {
    setPreviewManifestForTests({});
    const firstRender = render(<ProjectPreviewImage project={baseProject} eager />);
    const firstImg = screen.getByRole('img', { name: 'Demo App project preview' }) as HTMLImageElement;
    fireEvent.error(firstImg); // move to mShots
    Object.defineProperty(firstImg, 'naturalWidth', { configurable: true, value: 1200 });
    fireEvent.load(firstImg);
    expect(firstImg.src).toContain('s.wordpress.com/mshots/v1/');
    firstRender.unmount();

    // Same version reuses the verified mShots URL immediately
    const secondRender = render(<ProjectPreviewImage project={baseProject} eager />);
    const secondImg = screen.getByRole('img', { name: 'Demo App project preview' }) as HTMLImageElement;
    expect(secondImg.src).toContain('s.wordpress.com/mshots/v1/');
    secondRender.unmount();

    // Updated timestamp bypasses the old cache entry and starts fresh at Microlink
    const updatedProject = { ...baseProject, updatedAt: '2026-12-28T02:00:00Z' };
    render(<ProjectPreviewImage project={updatedProject} eager />);
    const updatedImg = screen.getByRole('img', { name: 'Demo App project preview' }) as HTMLImageElement;
    expect(updatedImg.src).toContain('api.microlink.io');
    expect(updatedImg.src).toContain('v=20261228-02');
  });

  it('waits for manifest before picking fallback so /og-image.jpg never poisons the cache', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      'kuberbassi-portfolio': {
        url: '/previews/kuberbassi-portfolio.webp',
        updatedAt: '2026-12-17T12:37:20Z',
      },
    }), { status: 200 })));

    const portfolio: Project = {
      ...baseProject,
      slug: 'kuberbassi-portfolio',
      link: 'https://www.kuberbassi.com',
    };
    render(<ProjectPreviewImage project={portfolio} eager />);

    const img = await screen.findByRole('img', { name: 'Demo App project preview' }) as HTMLImageElement;
    expect(img.src).toContain('/previews/kuberbassi-portfolio.webp');
    expect(img.src).not.toContain('/og-image.jpg');
  });
});

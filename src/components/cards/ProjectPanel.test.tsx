// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Project } from '../../types';
import { ProjectPanel } from './ProjectPanel';

const demoProject: Project = {
  title: 'Compactor',
  slug: 'compactor',
  desc: 'Thoughtful tools to make your files lighter, tidier, and ready to share.',
  tech: ['TypeScript'],
  link: 'https://compactor.kuberbassi.com',
  github: 'https://github.com/kuberbassi/compactor',
  stat: 'LIVE',
  featured: true,
  category: 'tools',
  year: '2026',
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ProjectPanel', () => {
  it('renders project logo, header actions, and fetched markdown README', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('# Compactor\n\nFast in-browser tools.', { status: 200 })));

    const onClosed = vi.fn();
    render(<ProjectPanel project={demoProject} onClosed={onClosed} />);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(document.body.querySelector('.project-panel__handle')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Compactor', level: 2 })).toBeTruthy();
    expect(document.body.querySelector('.project-panel__logo')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Live/i }).getAttribute('href')).toBe('https://compactor.kuberbassi.com');
    expect(screen.getByRole('link', { name: /Source/i }).getAttribute('href')).toBe('https://github.com/kuberbassi/compactor');

    await waitFor(() => {
      expect(document.body.querySelector('.markdown-body')?.textContent).toContain('Fast in-browser tools.');
      expect(document.body.querySelector('.project-panel__preview img')).toBeTruthy();
    });

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => {
      expect(onClosed).toHaveBeenCalledTimes(1);
    }, { timeout: 600 });
  });
});

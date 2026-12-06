// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { parseRepository, renderReadme } from './readme';

describe('readme service', () => {
  it('extracts owner/repo from GitHub URLs', () => {
    expect(parseRepository('https://github.com/kuberbassi/compactor')).toBe('kuberbassi/compactor');
    expect(parseRepository('https://github.com/kuberbassi/compactor.git#readme')).toBe('kuberbassi/compactor');
    expect(parseRepository('https://example.com/nope')).toBeNull();
    expect(parseRepository(undefined)).toBeNull();
  });

  it('renders GFM, strips scripts, and resolves relative assets and links', async () => {
    const html = await renderReadme(
      [
        '# Title',
        '',
        '| a | b |',
        '| - | - |',
        '| 1 | 2 |',
        '',
        '- Bullet item',
        '- [x] Completed item',
        '',
        '> [!NOTE]',
        '> Important detail',
        '',
        '![shot](./docs/shot.png)',
        '',
        '[guide](docs/guide.md) and [site](https://example.com) and [top](#title)',
        '',
        '<script>alert(1)</script>',
      ].join('\n'),
      'kuberbassi/demo',
    );

    expect(html).toContain('<table>');
    expect(html).toContain('<ul>');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('markdown-alert--note');
    expect(html).not.toContain('<script');
    expect(html).toContain('src="https://raw.githubusercontent.com/kuberbassi/demo/HEAD/docs/shot.png"');
    expect(html).toContain('href="https://github.com/kuberbassi/demo/blob/HEAD/docs/guide.md"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('id="title"');
    expect(html).toContain('href="#title"');
  });
});

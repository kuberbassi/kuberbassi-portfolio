const README_CANDIDATES = ['README.md', 'readme.md', 'Readme.md', 'README.markdown', 'README.MD'] as const;

const readmeCache = new Map<string, Promise<string | null>>();

/** Extracts `owner/repo` from a GitHub URL. */
export function parseRepository(url?: string): string | null {
  const match = url?.match(/github\.com\/([^/\s]+)\/([^/#?\s]+)/i);
  if (!match) return null;
  return `${match[1]}/${match[2].replace(/\.git$/i, '')}`;
}

/** Fetches the raw README markdown for a repository, or null when none exists. */
export function fetchReadme(repository: string): Promise<string | null> {
  const cached = readmeCache.get(repository);
  if (cached) return cached;

  const request = (async () => {
    for (const name of README_CANDIDATES) {
      try {
        const response = await fetch(`https://raw.githubusercontent.com/${repository}/HEAD/${name}`, { signal: AbortSignal.timeout(12_000) });
        if (response.ok) return await response.text();
        if (response.status !== 404) throw new Error(`README request failed (${response.status})`);
      } catch (error) {
        if (error instanceof TypeError || (error as Error).name === 'TimeoutError') throw error;
        if ((error as Error).message?.startsWith('README request failed')) throw error;
      }
    }
    try {
      const apiResponse = await fetch(`https://api.github.com/repos/${repository}/readme`, {
        headers: { Accept: 'application/vnd.github.raw+json' },
        signal: AbortSignal.timeout(12_000),
      });
      if (apiResponse.ok) return await apiResponse.text();
    } catch {
      /* ignore fallback error */
    }
    return null;
  })().catch((error) => {
    readmeCache.delete(repository);
    throw error;
  });

  readmeCache.set(repository, request);
  return request;
}

const slugify = (text: string) => text
  .toLowerCase()
  .trim()
  .replace(/[^\p{L}\p{N}\s-]/gu, '')
  .replace(/\s+/g, '-');

const absolutize = (value: string, base: string) => {
  try {
    return new URL(value, base).toString();
  } catch {
    return null;
  }
};

/**
 * Converts README markdown into sanitized HTML. Relative images resolve against
 * the repository's raw content, relative links against its GitHub tree, and
 * every external link opens in a new tab.
 */
export async function renderReadme(markdown: string, repository: string): Promise<string> {
  const [{ marked }, { default: DOMPurify }] = await Promise.all([import('marked'), import('dompurify')]);
  const html = await marked.parse(markdown, { gfm: true, breaks: false });
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select'],
    ADD_ATTR: ['target', 'checked', 'disabled', 'type'],
  });

  const template = document.createElement('template');
  template.innerHTML = clean;

  // Allow read-only GFM task list checkboxes while stripping any other input elements.
  template.content.querySelectorAll<HTMLInputElement>('input').forEach((input) => {
    const isTaskCheckbox = input.getAttribute('type') === 'checkbox' && input.closest('li');
    if (!isTaskCheckbox) {
      input.remove();
      return;
    }
    input.setAttribute('disabled', '');
    input.setAttribute('aria-label', input.hasAttribute('checked') ? 'Completed task' : 'Pending task');
    input.closest('li')?.classList.add('task-list-item');
  });

  // Style GitHub-style [!NOTE|TIP|IMPORTANT|WARNING|CAUTION] blockquote alerts.
  template.content.querySelectorAll<HTMLQuoteElement>('blockquote').forEach((quote) => {
    const firstP = quote.querySelector('p');
    const match = firstP?.innerHTML.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:<br\s*\/?>|\s)*/i);
    if (!match || !firstP) return;
    const kind = match[1].toLowerCase();
    firstP.innerHTML = firstP.innerHTML.slice(match[0].length);
    quote.classList.add('markdown-alert', `markdown-alert--${kind}`);
    const title = document.createElement('p');
    title.className = 'markdown-alert__title';
    title.textContent = kind.charAt(0).toUpperCase() + kind.slice(1);
    quote.prepend(title);
  });
  const rawBase = `https://raw.githubusercontent.com/${repository}/HEAD/`;
  const blobBase = `https://github.com/${repository}/blob/HEAD/`;

  template.content.querySelectorAll<HTMLImageElement | HTMLSourceElement>('img[src], source[src]').forEach((node) => {
    const resolved = absolutize(node.getAttribute('src') ?? '', rawBase);
    if (resolved) node.setAttribute('src', resolved);
    if (node instanceof HTMLImageElement) {
      node.setAttribute('loading', 'lazy');
      node.setAttribute('decoding', 'async');
      node.removeAttribute('height');
    }
  });

  template.content.querySelectorAll<HTMLElement>('source[srcset]').forEach((node) => node.removeAttribute('srcset'));

  template.content.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
    const href = anchor.getAttribute('href') ?? '';
    if (href.startsWith('#')) return;
    const resolved = absolutize(href, blobBase);
    if (!resolved) return;
    anchor.setAttribute('href', resolved);
    if (/^https?:/i.test(resolved)) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  });

  const used = new Set<string>();
  template.content.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6').forEach((heading) => {
    let slug = slugify(heading.textContent ?? '');
    if (!slug) return;
    let candidate = slug;
    for (let n = 1; used.has(candidate); n += 1) candidate = `${slug}-${n}`;
    slug = candidate;
    used.add(slug);
    heading.id = slug;
  });

  return template.innerHTML;
}

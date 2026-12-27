import fs from 'node:fs/promises';
import path from 'node:path';

const GITHUB_REPOS_URL = 'https://api.github.com/users/kuberbassi/repos?sort=updated&per_page=100';
const OUT_DIR = path.resolve('public/previews');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const VIEWPORT = { width: 1280, height: 800 };
const SETTLE_MS = 4500;
const NAV_TIMEOUT_MS = 30_000;
const LOGO_PATHS = [
  'public/logo.svg',
  'public/favicon.svg',
  'assets/logo.svg',
  'frontend/public/favicon.svg',
  'web/public/favicon.svg',
  'site/logo.svg',
  'favicon.svg',
  'logo.svg',
  'frontend/public/favicon-64.png',
  'public/favicon-dark.png',
  'public/favicon-64.png',
  'public/favicon.png',
  'public/assets/icons/KuberBassi.svg',
];

async function resolveLogoUrl(fullName, slug, headers) {
  try {
    const res = await fetch(`https://api.github.com/repos/${fullName}/git/trees/HEAD?recursive=1`, { headers });
    if (!res.ok) return undefined;
    const payload = await res.json();
    const files = new Set((payload.tree ?? []).map((entry) => entry.path).filter(Boolean));
    const match = [...LOGO_PATHS, `extension/assets/${slug}.svg`].find((candidate) => files.has(candidate));
    return match ? `https://raw.githubusercontent.com/${fullName}/HEAD/${match}` : undefined;
  } catch {
    return undefined;
  }
}

async function fetchLiveRepos() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'kuberbassi-portfolio-previews',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const response = await fetch(GITHUB_REPOS_URL, { headers });
  if (!response.ok) {
    throw new Error(`GitHub API failed with status ${response.status}`);
  }
  const repos = await response.json();
  return repos.filter((repo) =>
    !repo.fork
    && !repo.private
    && !repo.archived
    && repo.name.toLowerCase() !== 'kuberbassi'
    && typeof repo.homepage === 'string'
    && /^https?:\/\//i.test(repo.homepage.trim()),
  );
}

async function main() {
  const { chromium } = await import('playwright');
  let sharp = null;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    /* optional WebP optimization */
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  let previousManifest = {};
  try {
    previousManifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf8'));
  } catch {
    previousManifest = {};
  }

  const githubHeaders = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'kuberbassi-portfolio-previews',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) {
    githubHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const repos = await fetchLiveRepos();
  const nextManifest = {};
  const keepFiles = new Set(['manifest.json']);
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      colorScheme: 'dark',
    });

    for (const repo of repos) {
      const slug = repo.name.toLowerCase();
      const url = repo.homepage.trim();
      const ext = sharp ? 'webp' : 'png';
      const filename = `${slug}.${ext}`;
      const outputPath = path.join(OUT_DIR, filename);
      const existing = previousManifest[slug];

      // Skip recapture if the repo has not changed since last capture and file exists.
      if (existing?.updatedAt === repo.updated_at && existing?.url === `/previews/${filename}`) {
        try {
          await fs.access(outputPath);
          const logo = existing.logo ?? await resolveLogoUrl(repo.full_name, slug, githubHeaders);
          nextManifest[slug] = logo ? { ...existing, logo } : existing;
          keepFiles.add(filename);
          console.log(`skip (unchanged): ${slug}`);
          continue;
        } catch {
          /* recapture missing file */
        }
      }

      const page = await context.newPage();
      try {
        console.log(`capturing: ${slug} -> ${url}`);
        try {
          await page.goto(url, { waitUntil: 'networkidle', timeout: NAV_TIMEOUT_MS });
        } catch {
          await page.goto(url, { waitUntil: 'load', timeout: NAV_TIMEOUT_MS });
        }

        // Wait for fonts, WebGL frames, and entrance animations to finish cleanly.
        await page.evaluate(async () => {
          await document.fonts?.ready;
          await new Promise((resolve) => {
            let frames = 0;
            const step = () => {
              frames += 1;
              if (frames >= 6) resolve();
              else requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          });
        });
        await page.waitForTimeout(SETTLE_MS);

        const rawBuffer = await page.screenshot({ type: 'png', fullPage: false });
        if (sharp) {
          await sharp(rawBuffer)
            .resize(1200, 750, { fit: 'cover', position: 'top' })
            .webp({ quality: 84 })
            .toFile(outputPath);
        } else {
          await fs.writeFile(outputPath, rawBuffer);
        }

        const logo = await resolveLogoUrl(repo.full_name, slug, githubHeaders);
        nextManifest[slug] = {
          url: `/previews/${filename}`,
          ...(logo ? { logo } : {}),
          updatedAt: repo.updated_at,
          capturedAt: new Date().toISOString(),
        };
        keepFiles.add(filename);
        console.log(`saved: ${filename}`);
      } catch (error) {
        console.warn(`failed: ${slug} (${error instanceof Error ? error.message : String(error)})`);
        if (existing) {
          nextManifest[slug] = existing;
          const prevName = path.basename(existing.url);
          keepFiles.add(prevName);
        }
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  // Prune screenshots for repositories that were removed or no longer live.
  const entries = await fs.readdir(OUT_DIR);
  for (const entry of entries) {
    if (!keepFiles.has(entry)) {
      await fs.rm(path.join(OUT_DIR, entry), { force: true });
      console.log(`removed stale: ${entry}`);
    }
  }

  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(nextManifest, null, 2)}\n`);
  console.log(`manifest updated (${Object.keys(nextManifest).length} entries)`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

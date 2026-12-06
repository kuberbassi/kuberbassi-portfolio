<div align="center">
  <img src="./public/favicon.svg" width="96" height="96" alt="Kuber Bassi logo" />
  <h1>Kuber Bassi</h1>
  <p><strong>Independent engineer - personal portfolio and interactive workspace</strong></p>
  <p><a href="https://www.kuberbassi.com">www.kuberbassi.com</a></p>
</div>

[![CI](https://github.com/kuberbassi/kuberbassi-portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/kuberbassi/kuberbassi-portfolio/actions/workflows/ci.yml)

Personal website and portfolio of Kuber Bassi: an independent engineer building software, creative tools, and systems.

## Technology

- **Core:** React 19, TypeScript (strict), and Vite 7
- **Styling:** Tailwind CSS v4, component stylesheets, custom dark/gold editorial CSS system, and Plus Jakarta Sans
- **3D & Motion:** Three.js (`LogoThreeScene` instanced engraving emblem + topographic terrain layers), GSAP (`usePortfolioMotion`), and custom `IntersectionObserver` scroll choreography
- **Integrations:** Vercel serverless `/api/github-projects` endpoint (with runtime validation & optional `GITHUB_TOKEN`), on-demand GFM Markdown + lazy Mermaid v12 ESM preview drawer, Spotify embed, and Vercel Analytics / Speed Insights

## Architecture Notes

- **Responsive Modes:** Fine-pointer viewports (`>= 1024px`) use a full-viewport 6-slide keyboard/wheel deck (`Home`, `About`, `Toolkit`, `Work`, `Music`, `Contact`). Touch devices and `< 1024px` widths switch to native vertical `scroll-snap-type` scrolling with matching section/terrain lighting and condensed metadata tooltips.
- **Quality Gates:** Strict `tsc --noEmit`, ESLint (`eslint .`), Stylelint (`stylelint "src/**/*.css"`), Vitest + Testing Library + `axe-core` accessibility tests, and `vite build`.
- **Deployment:** Automated Git deployments target `main` in Vercel using `npm ci` (`node >=24 <25`). On Windows, if a local `npm ci` hits a locked native binary, close active Node/Vite servers before running `npm.cmd install`.

## Development

Requires **Node.js 24+** (`npm@11`).

```powershell
git clone https://github.com/kuberbassi/kuberbassi-portfolio.git
cd kuberbassi-portfolio
copy .env.example .env   # optional: set GITHUB_TOKEN for higher API limits
npm.cmd install
npm.cmd run dev
npm.cmd run check
```

`npm.cmd run check` runs strict TypeScript checking, JS/TS and CSS linting, all Vitest suites, and the production build. GitHub Actions runs the same gate automatically on pushes to `main` and pull requests.

Copyright 2026 Kuber Bassi.

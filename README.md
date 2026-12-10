<div align="center">
  <img src="./public/favicon.svg" width="96" height="96" alt="Kuber Bassi logo" />
  <h1>Kuber Bassi</h1>
  <p><strong>Personal portfolio website</strong></p>
  <p><a href="https://www.kuberbassi.com">www.kuberbassi.com</a></p>
</div>

[![CI](https://github.com/kuberbassi/kuberbassi-portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/kuberbassi/kuberbassi-portfolio/actions/workflows/ci.yml)

Personal website and portfolio of Kuber Bassi — software engineering, interactive systems, creative tools, and original music.

## Highlights

- **3D & Motion:** Interactive Three.js instanced KB emblem (`LogoThreeScene`), topographic terrain shaders, and GSAP editorial choreography across a desktop full-viewport deck and native touch scrolling.
- **Live GitHub Showcase:** Synchronized project carousel backed by `/api/github-projects` with an expandable Markdown & Mermaid README drawer (`ProjectPanel`).
- **Toolkit & Music:** Continuous technology marquee (`SkillObservatory`) and embedded Spotify track + streaming links.

## Rendering and interaction

The Three.js emblem uses instanced geometry; the terrain uses custom shaders and layered backgrounds. GSAP coordinates the desktop deck and transitions, while touch-sized layouts use native scrolling. Motion respects the reduced-motion preference.

```mermaid
flowchart LR
    INPUT["Desktop navigation / touch scroll"] --> MOTION["GSAP and native scrolling"]
    MOTION --> VIEW["Sections and Three.js visuals"]
    GITHUB["GitHub API"] --> PROXY["Serverless project endpoint"]
    PROXY --> GALLERY["Project gallery and README drawer"]
```

The serverless endpoint requests public GitHub repositories and caches successful responses. The gallery can open Markdown READMEs; Mermaid diagrams are rendered when present. API limits and network errors can affect live content. The `check` command below runs type, lint, accessibility/unit and production build checks.

## Stack

- **Frontend:** React 19, TypeScript (strict), Tailwind CSS v4, Vite 7
- **Graphics & Animation:** Three.js, GSAP
- **Backend / Deploy:** Vercel serverless API (`/api/github-projects`) & analytics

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

`npm.cmd run check` runs TypeScript (`tsc --noEmit`), ESLint, Stylelint, Vitest (`axe-core` accessibility & unit tests), and the production Vite build. GitHub Actions enforces the same gate on `main` and pull requests.

Copyright 2026 Kuber Bassi.

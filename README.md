# ping-website

The website of [ping](https://github.com/pmndre/ping), served at `ping.pmnd.re` by Cloudflare Pages.

The sources live in `site/` and build with Vite into the top of the repository (`index.html`, `assets/`, `fonts/`, `favicon.svg`, `_headers`), which Cloudflare Pages serves directly without a build step. Build before pushing:

```bash
npm install
npm run dev      # local dev server on http://localhost:5173
npm run build    # build static output into the repository root
```

| Path | What it is |
|---|---|
| `site/index.html` | Page layout and copy |
| `site/src/style.css` | 12/6/4 column Swiss grid, cool slate palette, macOS terminal chrome, hardware spec card |
| `site/src/terminal.ts` | Scripted macOS terminal simulation of `pingd setup`, quick download, idle boot, on-demand load, model swaps, and idle unload |
| `site/src/main.ts` | Scroll motion, hardware & API profile explorer, OS-aware install tabs, copy buttons |
| `site/public/fonts/` | Archivo (variable) and JetBrains Mono (variable), both SIL OFL |
| `site/public/_headers` | Cloudflare Pages cache headers |

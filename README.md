# Ping

[ping.pmnd.re](https://ping.pmnd.re) introduces the [Ping local AI scheduler](https://github.com/pmndre/ping). The terminal demo runs entirely in the browser. It never runs commands or contacts a local server.

## Development

```sh
npm ci
npm run dev
```

Run `npm run build` before pushing. Vite writes the static site to the repository root, which Cloudflare Pages serves without a build step. Commit the source and generated files together.

| Source | Contents |
|---|---|
| `site/index.html`, `site/src/style.css` | Single-screen layout, installer and terminal window |
| `site/src/main.ts` | Platform selection, clipboard and shared playback controls |
| `site/src/terminal.ts` | Setup, model downloads, idle server, simulated requests, model swaps and idle unload |
| `site/src/landscape.ts` | Canvas 2D layers, mouse parallax, wind, fireflies and radio beacon |
| `site/src/alpine.ts` | Pixel brushes for the mountains, lake, forest, cabin and dish |
| `site/src/sky.ts` | Pixel sky, ringed planet, galaxies, stars, meteors and ships |
| `site/public/fonts/` | Albert Sans and JetBrains Mono (SIL OFL) |

The night sky, mountains and forest follow the mouse at different speeds. The text and terminal stay still. The terminal replay button restarts setup. Pause stops both the demo and the scene. Visitors who prefer reduced motion see a still frame until they choose to play it.

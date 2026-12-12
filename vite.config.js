import path from "node:path";
import { defineConfig } from "vite";

// The sources live in site/; the built site goes to the top of the repository,
// where Cloudflare Pages serves it directly with no build step of its own.
export default defineConfig({
	root: "site",
	build: {
		outDir: "..",
		emptyOutDir: false,
		rollupOptions: {
			input: {
				index: path.join(import.meta.dirname, "site", "index.html"),
			},
		},
	},
	server: { cors: true },
	preview: { cors: true },
});

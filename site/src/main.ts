import { mountMacShell } from "./terminal";

const still = matchMedia("(prefers-reduced-motion: reduce)");

// ---- scroll-driven motion (CSS scroll timelines with JS fallback) ----

const FOLLOW: Array<[string, "page" | "top" | "arrive" | "enter"]> = [
	[".hatch .fill", "page"],
	[".crop", "top"],
	[".mac-window", "arrive"],
	[".src, .stats li", "enter"],
];
const timelines = CSS.supports("animation-timeline: view()") && CSS.supports("animation-range: cover");

if (!still.matches && timelines) {
	document.documentElement.classList.add("scrolls");
} else if (!still.matches) {
	type Mover = { el: HTMLElement; kind: (typeof FOLLOW)[number][1]; top: number; height: number; v: number };
	const movers: Mover[] = FOLLOW.flatMap(([sel, kind]) =>
		[...document.querySelectorAll<HTMLElement>(sel)].map((el) => ({ el, kind, top: 0, height: 0, v: NaN })),
	);
	const measure = () => {
		for (const m of movers) {
			let top = 0;
			for (let el: HTMLElement | null = m.el; el; el = el.offsetParent as HTMLElement | null) top += el.offsetTop;
			m.top = top;
			m.height = m.el.offsetHeight;
		}
	};
	const clamp = (n: number) => Math.min(1, Math.max(0, n));
	const aimOf = (m: Mover, y: number, screen: number) => {
		if (m.kind === "page") return clamp(y / Math.max(1, document.documentElement.scrollHeight - screen));
		if (m.kind === "top") return clamp(y / screen);
		const from = m.top - screen;
		if (m.kind === "arrive") return clamp((y - from) / ((m.height + screen) / 2));
		return clamp((y - from) / Math.max(1, Math.min(m.height, screen)));
	};
	let queued = false;
	const frame = () => {
		queued = false;
		const y = scrollY;
		const screen = innerHeight;
		for (const m of movers) {
			const v = aimOf(m, y, screen);
			if (Math.abs(v - m.v) < 0.0001) continue;
			m.v = v;
			m.el.style.setProperty("--v", v.toFixed(4));
		}
	};
	const follow = () => {
		if (!queued) {
			queued = true;
			requestAnimationFrame(frame);
		}
	};
	measure();
	document.documentElement.classList.add("moves");
	frame();
	addEventListener("scroll", follow, { passive: true });
	new ResizeObserver(() => {
		measure();
		follow();
	}).observe(document.querySelector("main") ?? document.body);
}

// ---- mount animated macOS shell ----

mountMacShell();

// ---- 03 · Hardware & API profile explorer ----

interface ProfileModel {
	name: string;
	badge: string;
	meta: string;
	sub: string;
	primary?: boolean;
}

interface ProfileSpec {
	num: string;
	caption: string;
	hw: string;
	rt: string;
	models: ProfileModel[];
	noteHtml: string;
	codeLabel: string;
	code: string;
}

const PROFILES: Record<string, ProfileSpec> = {
	mac16: {
		num: "03.01",
		caption: "16 GB MacBook: reserve 2 GB for macOS to unlock Qwen4 11.8 GB in RAM, or run drafted Inkling-2-Mini without sudo.",
		hw: "Apple M1–M4 · 16 GB Unified RAM",
		rt: "LookAtMyQuant · mlx",
		models: [
			{
				name: "Qwen4-35B-A3B · 11.8 GB",
				badge: "With 2 GB OS reserve",
				meta: "~11.8 GB RAM · 19.8 GB disk · native 3-bit MTP",
				sub: "Fits completely in RAM when pingd raises iogpu.wired_limit_mb=14336.",
				primary: true,
			},
			{
				name: "Inkling-2-Mini · 8.9 GB",
				badge: "No sudo needed",
				meta: "~9.7 GB RAM · 8.9 GB disk + 179 MB drafter",
				sub: "Fits inside the ~12 GB default macOS cap with fast drafted decode.",
			},
		],
		noteHtml: "macOS caps GPU-wired RAM at ~75%. Reserve 2 GB for macOS during <code>pingd setup</code> and a process-bound root guard sets <code>iogpu.wired_limit_mb</code> on launch and restores <code>0</code> on exit, crash, or <code>SIGKILL</code>.",
		codeLabel: "Setup & start on 16 GB Apple Silicon",
		code: `pingd setup                  # choose 2 GB OS reserve -> unlocks Qwen4 11.8 GB\npingd                        # boots idle at 0 GB on http://127.0.0.1:7464/v1`,
	},
	mac24: {
		num: "03.02",
		caption: "24 GB Apple Silicon: Qwen4 14.0 GB and drafted Inkling-2-Mini both fit in RAM and swap on demand.",
		hw: "Apple M3 / M4 Pro · 24 GB Unified RAM",
		rt: "LookAtMyQuant · mlx",
		models: [
			{
				name: "Qwen4-35B-A3B · 14.0 GB",
				badge: "Top pick",
				meta: "~14.0 GB RAM · 21.9 GB disk · 64k context",
				sub: "Matches BF16 teacher quality (95.3% AIME 2025, 87.9% GPQA Diamond).",
				primary: true,
			},
			{
				name: "Inkling-2-Mini · 8.9 GB",
				badge: "Fast companion",
				meta: "~9.7 GB RAM · 8.9 GB disk + 179 MB drafter",
				sub: "140/96 tok/s drafted decode and 1,784 tok/s prefill on M5 Max.",
			},
		],
		noteHtml: "Install both models in <code>pingd setup</code>. Heavy coding calls hit <code>qwen4-35b-a3b</code> while fast background tasks hit <code>inkling-2-mini</code>, with automatic draining between swaps.",
		codeLabel: "Pull both non-interactively",
		code: `pingd pull -m qwen4 --variant 14.0gb\npingd pull -m inkling --variant 8.9gb\npingd start --wait`,
	},
	mac64: {
		num: "03.03",
		caption: "36+ GB Apple Silicon: full-fidelity builds with zero compromise and instant warm responses.",
		hw: "Apple M3 / M4 / M5 Max · 36–128 GB RAM",
		rt: "LookAtMyQuant · mlx",
		models: [
			{
				name: "Qwen4-35B-A3B · 14.0 GB",
				badge: "BF16 parity",
				meta: "~14.0 GB RAM · 21.9 GB disk · ~32 tok/s + MTP",
				sub: "Full 64k context window with comfortable room left for Docker and IDEs.",
				primary: true,
			},
			{
				name: "Inkling-2-Mini · 12.8 GB",
				badge: "Teacher parity",
				meta: "~13.5 GB RAM · 12.7 GB disk + 179 MB drafter",
				sub: "0.008 KL divergence · 96.0% GSM8K · 95.7% HumanEval · 16/16 16k recall.",
			},
		],
		noteHtml: "On high-RAM Macs, default macOS GPU limits already exceed every build. No <code>sudo</code> needed, and <code>--idle-timeout 0</code> can keep your favorite model warm all day if you prefer.",
		codeLabel: "Check hardware and run background daemon",
		code: `pingd doctor\npingd start --wait --idle-timeout 30`,
	},
	cuda: {
		num: "03.04",
		caption: "Linux NVIDIA CUDA: isolated LookAtMyQuant runtime with speculative drafting and full 100% VRAM access.",
		hw: "Linux x86_64 · NVIDIA CUDA (16–24 GB VRAM)",
		rt: "LookAtMyQuant · cuda",
		models: [
			{
				name: "Qwen4-35B-A3B · 11.8 GB",
				badge: "16+ GB VRAM",
				meta: "~11.8 GB VRAM · 19.8 GB disk · native 3-bit MTP",
				sub: "Discrete GPUs expose 100% VRAM directly with no OS wired-memory cap.",
				primary: true,
			},
			{
				name: "Inkling-2-Mini · 8.9 GB",
				badge: "8–12+ GB VRAM",
				meta: "~9.7 GB VRAM · 8.9 GB disk + 179 MB drafter",
				sub: "Drafted MoE decode with prefix caching and automatic llama.cpp fallback.",
			},
		],
		noteHtml: "<code>pingd</code> probes NVIDIA VRAM automatically, boots an isolated LookAtMyQuant CUDA environment, and falls back cleanly to <code>llama-server</code> if CUDA libraries are unavailable.",
		codeLabel: "Inspect fitting variants as JSON",
		code: `pingd models --json\npingd start --wait`,
	},
	windows: {
		num: "03.05",
		caption: "Windows 10 & 11: one PowerShell command fetches private Node, prebuilt llama-server, and Unsloth Dynamic GGUFs.",
		hw: "Windows 10 / 11 · CUDA, Vulkan, or CPU",
		rt: "llama.cpp · gguf",
		models: [
			{
				name: "Inkling-2-Mini · Unsloth GGUF",
				badge: "Dynamic quant",
				meta: "UD-Q2_K_XL / UD-Q4_K_XL · 32k–64k context",
				sub: "Fast MoE decode via prebuilt llama-server with zero manual compilation.",
				primary: true,
			},
			{
				name: "Qwen4-35B-A3B · Unsloth GGUF",
				badge: "16–32+ GB RAM",
				meta: "UD-IQ1_S through UD-Q2_K_XL · verified SHA-256",
				sub: "Data and private Node live cleanly inside %LOCALAPPDATA%\\ping.",
			},
		],
		noteHtml: "Installs per-user without admin rights. Bind settings live in <code>%LOCALAPPDATA%\\ping\\config.json</code> so desktop apps and scripts find the local server automatically.",
		codeLabel: "Install and configure in PowerShell",
		code: `irm https://raw.githubusercontent.com/pmndre/ping/main/install.ps1 | iex\npingd setup\npingd`,
	},
	cpu: {
		num: "03.06",
		caption: "Intel Macs, AMD GPUs, and CPU-only boxes: picks compact Inkling-2-Mini or SSD-split builds to avoid swapping.",
		hw: "Intel Mac · AMD / iGPU · CPU-only",
		rt: "llama.cpp / flash split",
		models: [
			{
				name: "Inkling-2-Mini · Compact build",
				badge: "Low footprint",
				meta: "5.4B active MoE · low RAM & disk usage",
				sub: "Chosen automatically on tighter RAM, low disk, or CPU-only machines.",
				primary: true,
			},
			{
				name: "SSD Flash-Split builds",
				badge: "3.5–5.3 GB RAM",
				meta: "Streams cold MoE experts from NVMe SSD",
				sub: "Runs full Qwen4 11.8 GB quality inside 3.5 GB RAM on Apple Silicon.",
			},
		],
		noteHtml: "Pass <code>--router-mode fast</code> for faster SSD-split routing, or <code>--offline</code> once models are cached to refuse any future network calls.",
		codeLabel: "Run offline with custom idle timeout",
		code: `pingd --offline --idle-timeout 10`,
	},
	pine: {
		num: "03.07",
		caption: "Built as Pine's local model companion: zero cloud keys, auto-generated models.json, idle between agent wakes.",
		hw: "Pine + pingd · Local Agent Stack",
		rt: "GET /ping/endpoints",
		models: [
			{
				name: "pingd endpoints",
				badge: "Ready for Pine",
				meta: "Prints Pine models.json for all installed models",
				sub: "Exposes exact context limits, model IDs, and local base URL automatically.",
				primary: true,
			},
			{
				name: "Zero RAM between wakes",
				badge: "Event-driven fit",
				meta: "0 GB while Pine agents sleep",
				sub: "An event wakes a Pine agent, pingd loads the model, then unloads when done.",
			},
		],
		noteHtml: "Because bind <code>host</code> and <code>port</code> are stored in <code>~/.ping/config.json</code>, Pine and other local services discover the endpoint without hardcoding CLI flags.",
		codeLabel: "Generate Pine models.json config",
		code: `pingd endpoints\n# or fetch live from the running daemon:\ncurl -s http://127.0.0.1:7464/ping/endpoints`,
	},
	embed: {
		num: "03.08",
		caption: "Zero runtime dependencies: drive pingd over NDJSON + SSE from any language, or import PingServer in Node.",
		hw: "Subprocess CLI or In-Process Node",
		rt: "NDJSON · SSE · TypeScript",
		models: [
			{
				name: "Subprocess protocol",
				badge: "Any language",
				meta: "pingd serve --json · GET /ping/events · /ping/status",
				sub: "Stream live load progress, active client count, and model state via SSE.",
				primary: true,
			},
			{
				name: "PingServer API",
				badge: "In-process Node",
				meta: "Zero runtime deps · ESM + TypeScript types",
				sub: "Start an ephemeral port (port: 0) with live onStatus callbacks.",
			},
		],
		noteHtml: "Standard OpenAI endpoints (<code>/v1/chat/completions</code>, <code>/v1/models</code>, <code>/props</code>) sit alongside <code>/ping/status</code>, <code>/ping/events</code>, and <code>/ping/endpoints</code>.",
		codeLabel: "In-process Node (TypeScript)",
		code: `import { PingServer } from "./dist/index.js";\n\nconst server = new PingServer(\n  { host: "127.0.0.1", port: 0, idleTimeoutMin: 15 },\n  { onStatus: (s) => console.log(s.phase, s.modelId) },\n);\nconst { url, ready } = await server.start();\nawait ready; // idle at 0 GB until first /v1/chat/completions`,
	},
};

const profileList = document.querySelector<HTMLElement>("[data-profile-list]");
const specCard = document.querySelector<HTMLElement>("[data-spec-card]");
if (profileList && specCard) {
	const items = [...profileList.querySelectorAll<HTMLLIElement>("[data-profile]")];
	const capNum = document.querySelector<HTMLElement>("[data-profile-cap] i");
	const capText = document.querySelector<HTMLElement>("[data-cap-text]");
	const hwEl = specCard.querySelector<HTMLElement>("[data-spec-hw]");
	const rtEl = specCard.querySelector<HTMLElement>("[data-spec-rt]");
	const modelsEl = specCard.querySelector<HTMLElement>("[data-spec-models]");
	const noteEl = specCard.querySelector<HTMLElement>("[data-spec-note]");
	const codeLabelEl = specCard.querySelector<HTMLElement>("[data-spec-code-label]");
	const codeEl = specCard.querySelector<HTMLElement>("[data-spec-code]");
	const copyBtn = specCard.querySelector<HTMLButtonElement>("[data-spec-copy]");

	let activeKey = "mac16";

	const renderProfile = (key: string) => {
		const spec = PROFILES[key];
		if (!spec) return;
		activeKey = key;
		for (const li of items) {
			li.classList.toggle("on", li.dataset.profile === key);
		}
		if (capNum) capNum.textContent = spec.num;
		if (capText) capText.textContent = spec.caption;
		if (hwEl) hwEl.textContent = spec.hw;
		if (rtEl) rtEl.textContent = spec.rt;
		if (modelsEl) {
			modelsEl.innerHTML = spec.models
				.map(
					(m) => `
					<div class="spec-model${m.primary ? " primary" : ""}">
						<div class="spec-model-h"><b>${m.name}</b><em>${m.badge}</em></div>
						<div class="spec-model-meta">${m.meta}</div>
						<div class="spec-model-sub">${m.sub}</div>
					</div>`,
				)
				.join("");
		}
		if (noteEl) noteEl.innerHTML = spec.noteHtml;
		if (codeLabelEl) codeLabelEl.textContent = spec.codeLabel;
		if (codeEl) codeEl.textContent = spec.code;
		if (copyBtn) copyBtn.dataset.copy = spec.code;
	};

	for (const li of items) {
		const key = li.dataset.profile!;
		li.tabIndex = 0;
		li.setAttribute("role", "button");
		li.addEventListener("click", () => renderProfile(key));
		li.addEventListener("pointerenter", (e) => {
			if (e.pointerType === "mouse" && key !== activeKey) renderProfile(key);
		});
		li.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				renderProfile(key);
			}
		});
	}

	renderProfile(activeKey);
}

// ---- copy buttons ----

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy], [data-spec-copy]")) {
	button.addEventListener("click", async () => {
		const text = button.dataset.copy ?? "";
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
			button.textContent = "Copied";
		} catch {
			button.textContent = "Select it";
		}
		setTimeout(() => (button.textContent = "Copy"), 1600);
	});
}

// ---- 04 · Install card (OS detection + latest GitHub release) ----

const card = document.querySelector<HTMLElement>("[data-dl]");
if (card) {
	const tabs = [...card.querySelectorAll<HTMLButtonElement>(".os-tabs [data-os]")];
	const panes = [...card.querySelectorAll<HTMLElement>(".dl-os")];
	const show = (os: "unix" | "win") => {
		for (const tab of tabs) tab.setAttribute("aria-selected", String(tab.dataset.os === os));
		for (const pane of panes) pane.hidden = pane.dataset.os !== os;
	};
	for (const tab of tabs) {
		tab.addEventListener("click", () => show(tab.dataset.os as "unix" | "win"));
	}

	const ua = navigator.userAgent;
	const isWin = /Windows/.test(ua);
	const isMac = /Mac OS X|Macintosh/.test(ua);
	const isLinux = /Linux|X11/.test(ua) && !/Android/.test(ua);
	show(isWin ? "win" : "unix");

	const seen = card.querySelector<HTMLElement>("[data-dl-seen]");
	if (seen) {
		seen.textContent = isWin
			? "Looks like Windows"
			: isMac
				? "Looks like macOS"
				: isLinux
					? "Looks like Linux"
					: "Pick your system";
	}

	fetch("https://api.github.com/repos/pmndre/ping/releases/latest")
		.then((r) => (r.ok ? r.json() : Promise.reject()))
		.then((release: { tag_name?: string }) => {
			if (!release.tag_name) return;
			for (const v of card.querySelectorAll("[data-dl-version]")) {
				v.textContent = release.tag_name;
			}
		})
		.catch(() => {});
}

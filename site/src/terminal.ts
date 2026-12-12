// Simulated macOS Terminal running `pingd setup`, a quick model download,
// `pingd` startup at 0 GB idle, incoming OpenAI connections, on-demand loading,
// queued model swaps between Inkling-2-Mini and Qwen4-35B-A3B, and idle unload.
// Formatting mirrors ping/src/prompt.ts and ping/src/ui.ts verbatim.

export type ChapterId = "setup" | "download" | "idle" | "serve" | "swap" | "unload";

type LedState = "busy" | "ready" | "idle";

interface Frame {
	chapter: ChapterId;
	title: string;
	phase: string;
	led: LedState;
	caption: string;
	ramGb: number;
	html: string;
}

interface ReqRow {
	id: number;
	method: string;
	path: string;
	stream?: boolean;
	model?: string;
	client: string;
	state: "loading" | "active" | "queued" | "done";
	elapsed: string;
	code?: number;
}

const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const PROMPT = `<span class="t-prompt">dev@m4-pro</span> <span class="t-path">~</span> <span class="t-dim">%</span> `;
const MAX_GPU_GB = 20;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const b = (s: string) => `<span class="t-b">${esc(s)}</span>`;
const dim = (s: string) => `<span class="t-dim">${esc(s)}</span>`;
const gray = (s: string) => `<span class="t-gray">${esc(s)}</span>`;
const cyan = (s: string) => `<span class="t-cyan">${esc(s)}</span>`;
const cyanB = (s: string) => `<span class="t-cyan-b">${esc(s)}</span>`;
const green = (s: string) => `<span class="t-green">${esc(s)}</span>`;
const yellow = (s: string) => `<span class="t-yellow">${esc(s)}</span>`;
const cursor = `<span class="t-cursor"></span>`;

function renderBar(pct: number, width = 26): string {
	const clamped = Math.max(0, Math.min(100, pct));
	const filled = Math.round((clamped / 100) * width);
	const empty = Math.max(0, width - filled);
	const fullPart = filled > 0 ? "━".repeat(Math.max(0, filled - (empty > 0 ? 1 : 0))) : "";
	const tip = filled > 0 && empty > 0 ? "╸" : "";
	const rest = "─".repeat(empty);
	return `${cyan(fullPart + tip)}${gray(rest)}`;
}

function typeSlice(text: string, p: number): string {
	const n = Math.min(text.length, Math.floor(p * (text.length + 1)));
	return esc(text.slice(0, n));
}

function renderReqRow(r: ReqRow, spin: string): string {
	const icon =
		r.state === "active" || r.state === "loading"
			? cyan(spin)
			: r.state === "queued"
				? yellow("◌")
				: green("✓");
	const stateText =
		r.state === "active"
			? cyan(`running (${r.elapsed})`)
			: r.state === "loading"
				? yellow(`loading (${r.elapsed})`)
				: r.state === "queued"
					? yellow(`queued (${r.elapsed})`)
					: `${green(String(r.code ?? 200))}${dim(` · ${r.elapsed}`)}`;
	const streamTag = r.stream ? dim(" [sse]") : "";
	const modelTag = r.model ? `  ${dim(r.model)}` : "";
	return `    ${icon} ${dim(`#${r.id}`)}  ${esc(r.method)} ${esc(r.path)}${streamTag}${modelTag}  ${gray(r.client)}  ${stateText}`;
}

function renderSetupBanner(): string {
	return `${b("ping")} ${dim("setup")}  ${gray("·")}  Apple M4 Pro (20-core) · 24 GB RAM · 312 GB free · ${cyan("LookAtMyQuant (mlx)")}`;
}

function renderMemPrompt(selectedIdx: number): string[] {
	const opts = [
		{
			label: "macOS default",
			summary: "~18 GB for ping · ~6 GB for macOS & apps (no sudo)",
			note: "Keeps macOS default (~75% GPU cap); no sudo required.",
			pick: "Qwen4-35B-A3B 11.8 GB — fits in-RAM with default cap",
		},
		{
			label: "Balanced (4 GB for OS)",
			summary: "20 GB for ping · 4 GB for macOS & apps (good for daily apps + Pine)",
			note: "At startup: sudo sysctl iogpu.wired_limit_mb=20480 (resets on reboot)",
			pick: "Qwen4-35B-A3B 14.0 GB — highest quality BF16 parity in RAM",
		},
		{
			label: "High (2 GB for OS)",
			summary: "22 GB for ping · 2 GB for macOS & apps (dedicated AI session)",
			note: "At startup: sudo sysctl iogpu.wired_limit_mb=22528 (resets on reboot)",
			pick: "Qwen4-35B-A3B 14.0 GB — full 64k context + headroom",
		},
	];
	const lines = [
		`${cyan("?")} ${b("macOS GPU memory limit")} ${dim("(24 GB unified RAM)")}:`,
	];
	opts.forEach((o, i) => {
		const active = i === selectedIdx;
		const ptr = active ? cyan("❯") : " ";
		const lbl = active ? cyanB(o.label) : esc(o.label);
		lines.push(`  ${ptr} ${lbl}  ${dim(o.summary)}`);
	});
	const f = opts[selectedIdx]!;
	lines.push("");
	lines.push(`    ${dim(f.note)}`);
	lines.push(`    ${dim("Top model pick:")} ${green(f.pick)}`);
	lines.push(`  ${gray("↑/↓ move · Enter continue · Ctrl+C cancel")}`);
	return lines;
}

function renderModelPrompt(cursorIdx: number, inklingChecked: boolean): string[] {
	const items = [
		{
			group: `${b("Qwen4-35B-A3B")} ${dim("[qwen4-35b-a3b]")} ${green("(recommended)")}${dim(" — in-RAM build fits comfortably")}`,
			label: "14.0 GB",
			rec: true,
			checked: true,
			meta: "~14.0 GB RAM · 21.9 GB disk",
			d1: "Highest Qwen4 quality · matches BF16 (85.1% 3-task avg)",
			d2: "Speed: ~32 tok/s + native 3-bit MTP  ·  Reasoning: 95.3% AIME 2025 · 87.9% GPQA",
		},
		{
			group: "",
			label: "11.8 GB",
			rec: false,
			checked: false,
			meta: "~11.8 GB RAM · 19.8 GB disk",
			d1: "Fastest all-in-RAM Qwen4 · strong tool-use & reasoning",
			d2: "Speed: ~44 tok/s + native 3-bit MTP  ·  Reasoning: 95.3% AIME 2025 · 86.0% GPQA",
		},
		{
			group: `${b("Inkling-2-Mini")} ${dim("[inkling-2-mini]")}`,
			label: "8.9 GB",
			rec: true,
			checked: inklingChecked,
			meta: "~9.7 GB RAM · 8.9 GB disk + 180 MB drafter",
			d1: "Best speed + reasoning balance · fastest prefill & drafted decode",
			d2: "Speed: 140/96 tok/s drafted · 1,784 tok/s prefill  ·  96.5% GSM8K · 94.5% HumanEval",
		},
		{
			group: "",
			label: "5.4 GB",
			rec: false,
			checked: false,
			meta: "~6.4 GB RAM · 5.4 GB disk + 180 MB drafter",
			d1: "Compact & snappy · best sub-2 bpp quality, fastest code decode",
			d2: "Speed: 116/105 tok/s drafted · 1,552 tok/s prefill  ·  93.5% GSM8K",
		},
	];

	const lines = [
		`${cyan("?")} ${b("Select models to install or remove:")} ${gray(`[${cursorIdx + 1}/4]`)}`,
	];
	items.forEach((it, i) => {
		if (it.group) lines.push(`  ${it.group}`);
		const active = i === cursorIdx;
		const ptr = active ? cyan("❯") : " ";
		const box = it.checked ? green("[✓]") : gray("[ ]");
		const title = active ? cyanB(it.label) : esc(it.label);
		const badges: string[] = [];
		if (it.rec) badges.push(green("(recommended)"));
		if (it.checked) badges.push(green("[+ download]"));
		lines.push(`  ${ptr} ${box} ${title}${badges.length ? " " + badges.join(" ") : ""}  ${dim(it.meta)}`);
	});
	const f = items[cursorIdx]!;
	const dlCount = inklingChecked ? 2 : 1;
	const dlGb = inklingChecked ? "31.0" : "21.9";
	lines.push("");
	lines.push(`    ${dim(f.d1)}`);
	lines.push(`    ${dim(f.d2)}`);
	lines.push(`  ${dim("Changes:")} ${green(`+${dlCount} download (~${dlGb} GB)`)}`);
	lines.push(`  ${gray("↑/↓ move · Space toggle · Enter commit · Ctrl+C cancel")}`);
	return lines;
}

function renderDaemonScreen(opts: {
	phase: "idle" | "loading" | "ready";
	spin: string;
	loadedModel?: string;
	modelLine: string;
	serverLine: string;
	active: number;
	queued: number;
	total: number;
	recent: ReqRow[];
}): string {
	const dot =
		opts.phase === "ready"
			? green("●")
			: opts.phase === "idle"
				? yellow("●")
				: cyan(opts.spin);
	const serverIcon = opts.phase === "loading" ? cyan(opts.spin) : green("✓");

	const summaryParts: string[] = [];
	if (opts.active > 0) summaryParts.push(cyan(`${opts.active} active`));
	if (opts.queued > 0) summaryParts.push(yellow(`${opts.queued} queued`));
	if (summaryParts.length === 0) summaryParts.push(dim("idle"));
	summaryParts.push(dim(`${opts.total} ${opts.total === 1 ? "request" : "requests"}`));

	const lines = [
		`${PROMPT}pingd`,
		`${dot} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
		`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro (20-core) · 24 GB RAM (20 GB ping / 4 GB OS) · 281 GB free`,
		`  ${green("✓")} ${dim("Runtime ")}  LookAtMyQuant (mlx)`,
		`  ${green("✓")} ${dim("Model   ")}  ${opts.modelLine}`,
		`  ${serverIcon} ${dim("Server  ")}  ${opts.serverLine}`,
		"",
		`  ${dim("Clients   ")}  ${summaryParts.join(gray(" · "))}`,
	];
	for (const r of opts.recent.slice(0, 6)) {
		lines.push(renderReqRow(r, opts.spin));
	}
	lines.push("");
	lines.push(`  ${dim("Endpoints:")} ${cyan("pingd endpoints")}  ${dim("·  Dashboard: http://127.0.0.1:7464  ·  Ctrl+C to stop")}`);
	return lines.join("\n");
}

// Timeline chapter offsets in milliseconds (total loop = 26.8s)
export const CHAPTER_START: Record<ChapterId, number> = {
	setup: 0,
	download: 5400,
	idle: 9400,
	serve: 12000,
	swap: 17000,
	unload: 23400,
};
const TOTAL_MS = 26800;

function renderFrame(tMs: number): Frame {
	const t = ((tMs % TOTAL_MS) + TOTAL_MS) % TOTAL_MS;
	const spin = SPINNER[Math.floor(t / 90) % SPINNER.length]!;

	// -------------------------------------------------- 01 · SETUP (0 .. 5400)
	if (t < 5400) {
		if (t < 850) {
			const typed = typeSlice("pingd setup", t / 680);
			return {
				chapter: "setup",
				title: "dev@m4-pro — zsh",
				phase: "setup",
				led: "busy",
				caption: "Running pingd setup to inspect hardware and pick models",
				ramGb: 0,
				html: `${PROMPT}${typed}${cursor}`,
			};
		}
		if (t < 2400) {
			const sel = t < 1550 ? 0 : 1;
			return {
				chapter: "setup",
				title: "dev@m4-pro — pingd setup",
				phase: "setup",
				led: "busy",
				caption: sel === 0
					? "Apple Silicon detected: macOS defaults to ~75% GPU RAM"
					: "Reserving 4 GB for macOS unlocks Qwen4 14.0 GB in RAM",
				ramGb: 0,
				html: [
					`${PROMPT}pingd setup`,
					renderSetupBanner(),
					"",
					...renderMemPrompt(sel),
				].join("\n"),
			};
		}
		const committedMem = `${green("✓")} ${b("macOS GPU memory:")} ${cyan("20 GB for ping · 4 GB for macOS & apps (iogpu.wired_limit_mb=20480)")}`;
		if (t < 4950) {
			const cursorIdx = t < 3100 ? 0 : t < 3550 ? 1 : 2;
			const checked = t >= 4100;
			return {
				chapter: "setup",
				title: "dev@m4-pro — pingd setup",
				phase: "setup",
				led: "busy",
				caption: checked
					? "Selected Qwen4-35B-A3B (14.0 GB) + Inkling-2-Mini (8.9 GB) — pressing Enter"
					: "Multi-select checklist grouped by hardware recommendation",
				ramGb: 0,
				html: [
					`${PROMPT}pingd setup`,
					renderSetupBanner(),
					"",
					committedMem,
					"",
					...renderModelPrompt(cursorIdx, checked),
				].join("\n"),
			};
		}
		return {
			chapter: "setup",
			title: "dev@m4-pro — pingd setup",
			phase: "setup",
			led: "busy",
			caption: "Committed 2 models — starting runtime bootstrap and download",
			ramGb: 0,
			html: [
				`${PROMPT}pingd setup`,
				renderSetupBanner(),
				"",
				committedMem,
				"",
				`${green("✓")} ${b("Models:")} ${cyan("qwen4-35b-a3b (14.0gb), inkling-2-mini (8.9gb)")}`,
			].join("\n"),
		};
	}

	// -------------------------------------------------- 02 · DOWNLOAD (5400 .. 9400)
	if (t < 9400) {
		const dt = t - 5400; // 0 .. 4000
		const header = [
			`${PROMPT}pingd setup`,
			`${green("✓")} ${b("macOS GPU memory:")} ${cyan("20 GB for ping · 4 GB for macOS & apps (iogpu.wired_limit_mb=20480)")}`,
			`${green("✓")} ${b("Models:")} ${cyan("qwen4-35b-a3b (14.0gb), inkling-2-mini (8.9gb)")}`,
			"",
		];

		if (dt < 700) {
			const p = (dt / 700) * 100;
			return {
				chapter: "download",
				title: "dev@m4-pro — pingd setup",
				phase: "bootstrapping",
				led: "busy",
				caption: "Bootstrapping isolated LookAtMyQuant (mlx) runtime",
				ramGb: 0,
				html: [
					...header,
					`${cyan(spin)} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
					`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro (20-core) · 24 GB RAM · 312 GB free`,
					`  ${cyan(spin)} ${dim("Runtime ")}  LookAtMyQuant (mlx)`,
					`  ${gray("○")} ${dim("Model   ")}  Qwen4-35B-A3B LAMQ 14.0 GB (~14.0 GB RAM)`,
					`  ${gray("○")} ${dim("Server  ")}  ${dim("local cache")}`,
					"",
					`  ${renderBar(p)} ${b(p.toFixed(1).padStart(5) + "%")}  ${cyan("Installing isolated LookAtMyQuant runtime")}`,
				].join("\n"),
			};
		}

		if (dt < 2150) {
			const p = Math.min(100, ((dt - 700) / 1400) * 100);
			const doneGb = (21.94 * p) / 100;
			const fileIdx = Math.min(5, Math.max(1, Math.ceil((p / 100) * 5)));
			const eta = Math.max(1, Math.round((100 - p) * 0.28));
			return {
				chapter: "download",
				title: "dev@m4-pro — pingd setup",
				phase: "downloading",
				led: "busy",
				caption: "Pulling Qwen4-35B-A3B from Hugging Face (resumable, SHA-256 verified)",
				ramGb: 0,
				html: [
					...header,
					`${cyan(spin)} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
					`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro (20-core) · 24 GB RAM · 312 GB free`,
					`  ${green("✓")} ${dim("Runtime ")}  LookAtMyQuant (mlx)`,
					`  ${cyan(spin)} ${dim("Model   ")}  Qwen4-35B-A3B LAMQ 14.0 GB (~14.0 GB RAM)`,
					`  ${gray("○")} ${dim("Server  ")}  ${dim("local cache")}`,
					"",
					`  ${renderBar(p)} ${b(p.toFixed(1).padStart(5) + "%")}  ${cyan(`${doneGb.toFixed(1)} GB / 21.9 GB · 684 MB/s · ETA ${eta}s · ${fileIdx}/5 files`)}`,
					`  ${dim("↳")} ${dim(`model-0000${fileIdx}-of-00005.safetensors`)}`,
				].join("\n"),
			};
		}

		if (dt < 3300) {
			const p = Math.min(100, ((dt - 2150) / 1100) * 100);
			const doneGb = (9.03 * p) / 100;
			const files = p > 84 ? 4 : p > 50 ? 3 : 2;
			const fileName = p > 84 ? "mtp_4bit.safetensors (179 MB drafter)" : `model-0000${files}-of-00003.safetensors`;
			return {
				chapter: "download",
				title: "dev@m4-pro — pingd setup",
				phase: "downloading",
				led: "busy",
				caption: "Pulling Inkling-2-Mini 8.9 GB + 179 MB 4-bit DSpark drafter",
				ramGb: 0,
				html: [
					...header,
					`${cyan(spin)} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
					`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro (20-core) · 24 GB RAM · 312 GB free`,
					`  ${green("✓")} ${dim("Runtime ")}  LookAtMyQuant (mlx)`,
					`  ${cyan(spin)} ${dim("Model   ")}  Inkling-2-Mini LAMQ 8.9 GB + drafter (~9.7 GB RAM)`,
					`  ${gray("○")} ${dim("Server  ")}  ${dim("local cache")}`,
					"",
					`  ${renderBar(p)} ${b(p.toFixed(1).padStart(5) + "%")}  ${cyan(`${doneGb.toFixed(2)} GB / 9.03 GB · 718 MB/s · ${files}/4 files`)}`,
					`  ${dim("↳")} ${dim(fileName)}`,
				].join("\n"),
			};
		}

		return {
			chapter: "download",
			title: "dev@m4-pro — zsh",
			phase: "installed",
			led: "ready",
			caption: "Verified SHA-256 checksums and saved ~/.ping/config.json",
			ramGb: 0,
			html: [
				...header,
				`${green("●")} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
				`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro (20-core) · 24 GB RAM · 281 GB free`,
				`  ${green("✓")} ${dim("Runtime ")}  LookAtMyQuant (mlx)`,
				`  ${green("✓")} ${dim("Model   ")}  Downloaded 2 models`,
				"",
				dim("macOS GPU limit configured: 20 GB for ping · 4 GB for macOS & apps (iogpu.wired_limit_mb=20480)."),
				`Ready. Run ${cyan("pingd")} to start the scheduler, and ${cyan("pingd endpoints")} for the JSON config.`,
				`${PROMPT}${cursor}`,
			].join("\n"),
		};
	}

	// -------------------------------------------------- 03 · IDLE 0 GB (9400 .. 12000)
	if (t < 12000) {
		const dt = t - 9400;
		if (dt < 550) {
			return {
				chapter: "idle",
				title: "dev@m4-pro — zsh",
				phase: "starting",
				led: "busy",
				caption: "Starting pingd on-demand scheduler",
				ramGb: 0,
				html: `${PROMPT}${typeSlice("pingd", dt / 420)}${cursor}`,
			};
		}
		return {
			chapter: "idle",
			title: "dev@m4-pro — pingd",
			phase: "idle · 0 GB",
			led: "idle",
			caption: "Booted idle at 0 GB RAM — listening on http://127.0.0.1:7464/v1",
			ramGb: 0,
			html: renderDaemonScreen({
				phase: "idle",
				spin,
				modelLine: `idle (0 GB loaded) · ready: qwen4-35b-a3b, inkling-2-mini`,
				serverLine: `${yellow("http://127.0.0.1:7464/v1")}  ${dim("standby (loads on request · idle unload: 15m)")}`,
				active: 0,
				queued: 0,
				total: 0,
				recent: [],
			}),
		};
	}

	// -------------------------------------------------- 04 · LOAD & SERVE (12000 .. 17000)
	if (t < 17000) {
		const dt = t - 12000; // 0 .. 5000
		if (dt < 1300) {
			const sec = (dt / 1000).toFixed(1);
			const ramp = Math.min(9.7, (dt / 1200) * 9.7);
			return {
				chapter: "serve",
				title: "dev@m4-pro — pingd",
				phase: "loading",
				led: "busy",
				caption: "First request from pine-agent wakes inkling-2-mini on demand",
				ramGb: ramp,
				html: renderDaemonScreen({
					phase: "loading",
					spin,
					modelLine: `Inkling-2-Mini LAMQ 8.9 GB + drafter (~9.7 GB RAM)`,
					serverLine: `loading inkling-2-mini on http://127.0.0.1:7464...`,
					active: 1,
					queued: 0,
					total: 1,
					recent: [
						{ id: 1, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "loading", elapsed: `${sec}s` },
					],
				}),
			};
		}
		if (dt < 2500) {
			const sec = ((dt - 300) / 1000).toFixed(1);
			return {
				chapter: "serve",
				title: "dev@m4-pro — pingd",
				phase: "ready",
				led: "ready",
				caption: "Inkling-2-Mini loaded with 4-bit DSpark drafter — streaming SSE response",
				ramGb: 9.7,
				html: renderDaemonScreen({
					phase: "ready",
					spin,
					modelLine: `Inkling-2-Mini LAMQ 8.9 GB + drafter (~9.7 GB RAM)`,
					serverLine: `${green("http://127.0.0.1:7464/v1")}  ${dim("loaded: inkling-2-mini · idle unload: 15m")}`,
					active: 1,
					queued: 0,
					total: 1,
					recent: [
						{ id: 1, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "active", elapsed: `${sec}s` },
					],
				}),
			};
		}
		if (dt < 4000) {
			const s2 = ((dt - 2400) / 1000).toFixed(1);
			const s3 = Math.max(0.1, (dt - 2850) / 1000).toFixed(1);
			const has3 = dt >= 2850;
			const recent: ReqRow[] = [
				...(has3 ? [{ id: 3, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-swarm", state: "active" as const, elapsed: `${s3}s` }] : []),
				{ id: 2, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "cursor", state: "active", elapsed: `${s2}s` },
				{ id: 1, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "done", code: 200, elapsed: "2.2s" },
			];
			return {
				chapter: "serve",
				title: "dev@m4-pro — pingd",
				phase: "ready",
				led: "ready",
				caption: "Model stays warm across concurrent clients (Cursor + Pine swarm)",
				ramGb: 9.7,
				html: renderDaemonScreen({
					phase: "ready",
					spin,
					modelLine: `Inkling-2-Mini LAMQ 8.9 GB + drafter (~9.7 GB RAM)`,
					serverLine: `${green("http://127.0.0.1:7464/v1")}  ${dim("loaded: inkling-2-mini · idle unload: 15m")}`,
					active: has3 ? 2 : 1,
					queued: 0,
					total: has3 ? 3 : 2,
					recent,
				}),
			};
		}
		return {
			chapter: "serve",
			title: "dev@m4-pro — pingd",
			phase: "ready",
			led: "ready",
			caption: "Requests completed with zero reload overhead — keeping model warm",
			ramGb: 9.7,
			html: renderDaemonScreen({
				phase: "ready",
				spin,
				modelLine: `Inkling-2-Mini LAMQ 8.9 GB + drafter (~9.7 GB RAM)`,
				serverLine: `${green("http://127.0.0.1:7464/v1")}  ${dim("loaded: inkling-2-mini · idle unload: 15m")}`,
				active: 0,
				queued: 0,
				total: 3,
				recent: [
					{ id: 3, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-swarm", state: "done", code: 200, elapsed: "1.1s" },
					{ id: 2, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "cursor", state: "done", code: 200, elapsed: "1.4s" },
					{ id: 1, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "done", code: 200, elapsed: "2.2s" },
				],
			}),
		};
	}

	// -------------------------------------------------- 05 · SWAP MODELS (17000 .. 23400)
	if (t < 23400) {
		const dt = t - 17000; // 0 .. 6400
		const baseHistory: ReqRow[] = [
			{ id: 3, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-swarm", state: "done", code: 200, elapsed: "1.1s" },
			{ id: 2, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "cursor", state: "done", code: 200, elapsed: "1.4s" },
		];

		// 0..1150: #4 running on inkling while #5 (qwen4) queues cleanly until #4 finishes
		if (dt < 1150) {
			const s4 = ((dt + 400) / 1000).toFixed(1);
			const s5 = (dt / 1000).toFixed(1);
			return {
				chapter: "swap",
				title: "dev@m4-pro — pingd",
				phase: "draining",
				led: "ready",
				caption: "pine-coder requested qwen4-35b-a3b — draining in-flight #4 before swapping",
				ramGb: 9.7,
				html: renderDaemonScreen({
					phase: "ready",
					spin,
					modelLine: `Inkling-2-Mini LAMQ 8.9 GB + drafter (~9.7 GB RAM)`,
					serverLine: `${green("http://127.0.0.1:7464/v1")}  ${dim("loaded: inkling-2-mini · idle unload: 15m")}`,
					active: 1,
					queued: 1,
					total: 5,
					recent: [
						{ id: 5, method: "POST", path: "/v1/chat/completions", stream: true, model: "qwen4-35b-a3b", client: "pine-coder", state: "queued", elapsed: `${s5}s` },
						{ id: 4, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "active", elapsed: `${s4}s` },
						...baseHistory,
					],
				}),
			};
		}

		// 1150..2550: #4 done -> unloading inkling, loading qwen4-35b-a3b (14.0 GB)
		if (dt < 2550) {
			const p = (dt - 1150) / 1400;
			const ram = p < 0.3 ? 9.7 * (1 - p / 0.3) : ((p - 0.3) / 0.7) * 14.0;
			const s5 = ((dt - 1150) / 1000 + 1.1).toFixed(1);
			return {
				chapter: "swap",
				title: "dev@m4-pro — pingd",
				phase: "swapping",
				led: "busy",
				caption: "Unloaded inkling-2-mini (0 GB) — loading Qwen4-35B-A3B LAMQ 14.0 GB",
				ramGb: ram,
				html: renderDaemonScreen({
					phase: "loading",
					spin,
					modelLine: `Qwen4-35B-A3B LAMQ 14.0 GB (~14.0 GB RAM)`,
					serverLine: `loading qwen4-35b-a3b on http://127.0.0.1:7464...`,
					active: 1,
					queued: 0,
					total: 5,
					recent: [
						{ id: 5, method: "POST", path: "/v1/chat/completions", stream: true, model: "qwen4-35b-a3b", client: "pine-coder", state: "loading", elapsed: `${s5}s` },
						{ id: 4, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "done", code: 200, elapsed: "1.5s" },
						...baseHistory,
					],
				}),
			};
		}

		// 2550..4650: Qwen4 ready, serves #5, #6 (/v1/models), #7
		if (dt < 4650) {
			const step2 = dt >= 3600;
			const s5 = ((dt - 2550) / 1000 + 2.5).toFixed(1);
			const s7 = ((dt - 3600) / 1000).toFixed(1);
			const recent: ReqRow[] = step2
				? [
					{ id: 7, method: "POST", path: "/v1/chat/completions", stream: true, model: "qwen4-35b-a3b", client: "pine-coder", state: "active", elapsed: `${s7}s` },
					{ id: 6, method: "GET", path: "/v1/models", client: "openai-sdk", state: "done", code: 200, elapsed: "3ms" },
					{ id: 5, method: "POST", path: "/v1/chat/completions", stream: true, model: "qwen4-35b-a3b", client: "pine-coder", state: "done", code: 200, elapsed: "3.4s" },
					{ id: 4, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "done", code: 200, elapsed: "1.5s" },
					baseHistory[0]!,
				]
				: [
					{ id: 5, method: "POST", path: "/v1/chat/completions", stream: true, model: "qwen4-35b-a3b", client: "pine-coder", state: "active", elapsed: `${s5}s` },
					{ id: 4, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "done", code: 200, elapsed: "1.5s" },
					...baseHistory,
				];
			return {
				chapter: "swap",
				title: "dev@m4-pro — pingd",
				phase: "ready",
				led: "ready",
				caption: "Qwen4-35B-A3B active in RAM (14.0 GB) — serving tool calls + OpenAI SDK",
				ramGb: 14.0,
				html: renderDaemonScreen({
					phase: "ready",
					spin,
					modelLine: `Qwen4-35B-A3B LAMQ 14.0 GB (~14.0 GB RAM)`,
					serverLine: `${green("http://127.0.0.1:7464/v1")}  ${dim("loaded: qwen4-35b-a3b · idle unload: 15m")}`,
					active: 1,
					queued: 0,
					total: step2 ? 7 : 5,
					recent,
				}),
			};
		}

		// 4650..6400: Swap back to inkling-2-mini for a quick curl request (#8)
		const swappingBack = dt < 5550;
		const pBack = Math.min(1, (dt - 4650) / 900);
		const ramBack = swappingBack ? (pBack < 0.35 ? 14.0 * (1 - pBack / 0.35) : ((pBack - 0.35) / 0.65) * 9.7) : 9.7;
		const done8 = dt >= 6050;
		return {
			chapter: "swap",
			title: "dev@m4-pro — pingd",
			phase: swappingBack ? "swapping" : "ready",
			led: swappingBack ? "busy" : "ready",
			caption: swappingBack
				? "curl asked for inkling-2-mini — swapping from Qwen4 back to Inkling"
				: "Swapped back to Inkling-2-Mini (9.7 GB) and served curl request",
			ramGb: ramBack,
			html: renderDaemonScreen({
				phase: swappingBack ? "loading" : "ready",
				spin,
				modelLine: `Inkling-2-Mini LAMQ 8.9 GB + drafter (~9.7 GB RAM)`,
				serverLine: swappingBack
					? `loading inkling-2-mini on http://127.0.0.1:7464...`
					: `${green("http://127.0.0.1:7464/v1")}  ${dim("loaded: inkling-2-mini · idle unload: 15m")}`,
				active: done8 ? 0 : 1,
				queued: 0,
				total: 8,
				recent: [
					{
						id: 8,
						method: "POST",
						path: "/v1/chat/completions",
						stream: true,
						model: "inkling-2-mini",
						client: "curl",
						state: swappingBack ? "loading" : done8 ? "done" : "active",
						code: 200,
						elapsed: done8 ? "1.3s" : `${((dt - 4650) / 1000).toFixed(1)}s`,
					},
					{ id: 7, method: "POST", path: "/v1/chat/completions", stream: true, model: "qwen4-35b-a3b", client: "pine-coder", state: "done", code: 200, elapsed: "2.0s" },
					{ id: 6, method: "GET", path: "/v1/models", client: "openai-sdk", state: "done", code: 200, elapsed: "3ms" },
					{ id: 5, method: "POST", path: "/v1/chat/completions", stream: true, model: "qwen4-35b-a3b", client: "pine-coder", state: "done", code: 200, elapsed: "3.4s" },
					{ id: 4, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "done", code: 200, elapsed: "1.5s" },
				],
			}),
		};
	}

	// -------------------------------------------------- 06 · IDLE UNLOAD (23400 .. 26800)
	const dt = t - 23400; // 0 .. 3400
	const unloaded = dt >= 750;
	const ram = unloaded ? 0 : 9.7 * (1 - dt / 750);
	return {
		chapter: "unload",
		title: "dev@m4-pro — pingd",
		phase: unloaded ? "idle · 0 GB" : "unloading",
		led: unloaded ? "idle" : "busy",
		caption: unloaded
			? "15m idle timeout reached — model unloaded, RAM back to 0.0 GB"
			: "No traffic for 15 minutes — releasing 9.7 GB back to macOS",
		ramGb: ram,
		html: renderDaemonScreen({
			phase: "idle",
			spin,
			modelLine: unloaded
				? `idle (0 GB loaded) · ready: qwen4-35b-a3b, inkling-2-mini`
				: `unloading inkling-2-mini...`,
			serverLine: `${yellow("http://127.0.0.1:7464/v1")}  ${dim("standby (loads on request · idle unload: 15m)")}`,
			active: 0,
			queued: 0,
			total: 8,
			recent: [
				{ id: 8, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "curl", state: "done", code: 200, elapsed: "1.3s" },
				{ id: 7, method: "POST", path: "/v1/chat/completions", stream: true, model: "qwen4-35b-a3b", client: "pine-coder", state: "done", code: 200, elapsed: "2.0s" },
				{ id: 6, method: "GET", path: "/v1/models", client: "openai-sdk", state: "done", code: 200, elapsed: "3ms" },
				{ id: 5, method: "POST", path: "/v1/chat/completions", stream: true, model: "qwen4-35b-a3b", client: "pine-coder", state: "done", code: 200, elapsed: "3.4s" },
				{ id: 4, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-agent", state: "done", code: 200, elapsed: "1.5s" },
			],
		}),
	};
}

export function mountMacShell(): void {
	const root = document.querySelector<HTMLElement>("[data-mac-shell]");
	const screen = root?.querySelector<HTMLElement>("[data-shell-screen]");
	if (!root || !screen) return;

	const titleEl = root.querySelector<HTMLElement>("[data-shell-title]");
	const phaseEl = root.querySelector<HTMLElement>("[data-shell-phase]");
	const ledEl = root.querySelector<HTMLElement>("[data-shell-led]");
	const captionEl = root.querySelector<HTMLElement>("[data-shell-caption]");
	const meterEl = root.querySelector<HTMLElement>("[data-shell-meter]");
	const ramValEl = root.querySelector<HTMLElement>("[data-shell-ram-val]");
	const headerMemEl = document.querySelector<HTMLElement>("[data-shell-mem]");
	const chapters = [...document.querySelectorAll<HTMLButtonElement>("[data-shell-chapters] [data-chapter]")];
	const toggleBtn = document.querySelector<HTMLButtonElement>("[data-shell-toggle]");
	const replayBtn = document.querySelector<HTMLButtonElement>("[data-shell-replay]");

	const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
	let elapsed = reduced ? CHAPTER_START.serve + 2600 : 0;
	let paused = reduced;
	let visible = true;
	let lastNow = performance.now();
	let lastHtml = "";
	let lastChapter: ChapterId | "" = "";

	const updateToggleLabel = () => {
		if (!toggleBtn) return;
		toggleBtn.textContent = paused ? "Play" : "Pause";
		toggleBtn.setAttribute("aria-label", paused ? "Play simulation" : "Pause simulation");
	};

	const paint = () => {
		const f = renderFrame(elapsed);
		if (f.html !== lastHtml) {
			screen.innerHTML = f.html;
			lastHtml = f.html;
		}
		if (titleEl && titleEl.textContent !== f.title) titleEl.textContent = f.title;
		if (phaseEl && phaseEl.textContent !== f.phase) phaseEl.textContent = f.phase;
		if (ledEl && ledEl.dataset.state !== f.led) ledEl.dataset.state = f.led;
		if (captionEl && captionEl.textContent !== f.caption) captionEl.textContent = f.caption;

		const pct = Math.min(100, Math.max(0, (f.ramGb / MAX_GPU_GB) * 100));
		if (meterEl) meterEl.style.width = `${pct.toFixed(1)}%`;
		const ramStr = `${f.ramGb.toFixed(1)} / ${MAX_GPU_GB} GB`;
		if (ramValEl && ramValEl.textContent !== ramStr) ramValEl.textContent = ramStr;
		const hdrStr = `RAM · ${f.ramGb.toFixed(1)} GB`;
		if (headerMemEl && headerMemEl.textContent !== hdrStr) headerMemEl.textContent = hdrStr;

		if (f.chapter !== lastChapter) {
			lastChapter = f.chapter;
			for (const btn of chapters) {
				btn.setAttribute("aria-selected", String(btn.dataset.chapter === f.chapter));
			}
		}
	};

	const tick = (now: number) => {
		const dt = Math.min(100, Math.max(0, now - lastNow));
		lastNow = now;
		if (!paused && visible) {
			elapsed = (elapsed + dt) % TOTAL_MS;
			paint();
		}
		requestAnimationFrame(tick);
	};

	for (const btn of chapters) {
		btn.addEventListener("click", () => {
			const id = btn.dataset.chapter as ChapterId;
			elapsed = CHAPTER_START[id] ?? 0;
			if (id === "serve" && paused) elapsed += 2600;
			if (id === "swap" && paused) elapsed += 2700;
			if (id === "unload" && paused) elapsed += 900;
			paint();
		});
	}

	toggleBtn?.addEventListener("click", () => {
		paused = !paused;
		lastNow = performance.now();
		updateToggleLabel();
	});

	replayBtn?.addEventListener("click", () => {
		elapsed = 0;
		paused = false;
		lastNow = performance.now();
		updateToggleLabel();
		paint();
	});

	new IntersectionObserver(
		([entry]) => {
			visible = Boolean(entry?.isIntersecting);
			lastNow = performance.now();
		},
		{ threshold: 0.15 },
	).observe(root);

	updateToggleLabel();
	paint();
	requestAnimationFrame(tick);
}

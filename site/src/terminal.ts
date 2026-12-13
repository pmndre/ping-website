// Simulated macOS Terminal running `pingd setup`, a quick model download,
// `pingd` startup at 0 GB idle, incoming OpenAI connections, on-demand loading,
// queued model swaps between Inkling-2-Mini and Qwen4-35B-A3B, and idle unload.
// Formatting mirrors ping/src/prompt.ts, ping/src/ui.ts, and docs/images/terminal.png.

interface Frame {
	title: string;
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
const PROMPT = `<span class="t-path">~</span> <span class="t-cyan">&gt;</span> `;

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
	return `${b("ping")} ${dim("setup")}  ${gray("·")}  Apple M4 Pro · 24 GB RAM · 312 GB free · ${cyan("LookAtMyQuant (mlx)")}`;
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
			summary: "20 GB for ping · 4 GB for macOS & apps (daily apps + Pine)",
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
			group: `${b("Qwen4-35B-A3B")} ${dim("[qwen4-35b-a3b]")} ${green("(recommended)")}`,
			label: "14.0 GB",
			rec: true,
			checked: true,
			meta: "~14.0 GB RAM · 21.9 GB disk",
			d1: "Highest Qwen4 quality · matches BF16 (85.1% 3-task avg)",
			d2: "Speed: ~32 tok/s + native 3-bit MTP  ·  95.3% AIME · 87.9% GPQA",
		},
		{
			group: "",
			label: "11.8 GB",
			rec: false,
			checked: false,
			meta: "~11.8 GB RAM · 19.8 GB disk",
			d1: "Fastest all-in-RAM Qwen4 · strong tool-use & reasoning",
			d2: "Speed: ~44 tok/s + native 3-bit MTP  ·  95.3% AIME · 86.0% GPQA",
		},
		{
			group: `${b("Inkling-2-Mini")} ${dim("[inkling-2-mini]")}`,
			label: "8.9 GB",
			rec: true,
			checked: inklingChecked,
			meta: "~9.7 GB RAM · 8.9 GB disk + 180 MB drafter",
			d1: "Best speed + reasoning balance · fastest prefill & drafted decode",
			d2: "Speed: 140/96 tok/s drafted · 1,784 tok/s prefill  ·  96.5% GSM8K",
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
		"",
		`${dot} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
		`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro · 24 GB RAM (20 GB ping / 4 GB OS) · 281 GB free`,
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

const TOTAL_MS = 26800;

function renderFrame(tMs: number): Frame {
	const t = ((tMs % TOTAL_MS) + TOTAL_MS) % TOTAL_MS;
	const spin = SPINNER[Math.floor(t / 90) % SPINNER.length]!;

	// -------------------------------------------------- 01 · SETUP (0 .. 5400)
	if (t < 5400) {
		if (t < 850) {
			return {
				title: "zsh",
				html: `${PROMPT}${typeSlice("pingd setup", t / 680)}${cursor}`,
			};
		}
		if (t < 2400) {
			const sel = t < 1550 ? 0 : 1;
			return {
				title: "pingd setup — zsh",
				html: [
					`${PROMPT}pingd setup`,
					"",
					renderSetupBanner(),
					"",
					...renderMemPrompt(sel),
				].join("\n"),
			};
		}
		const committedMem = `${green("✓")} ${b("macOS GPU memory:")} ${cyan("20 GB for ping · 4 GB for macOS & apps")}`;
		if (t < 4950) {
			const cursorIdx = t < 3100 ? 0 : t < 3550 ? 1 : 2;
			const checked = t >= 4100;
			return {
				title: "pingd setup — zsh",
				html: [
					`${PROMPT}pingd setup`,
					"",
					renderSetupBanner(),
					"",
					committedMem,
					"",
					...renderModelPrompt(cursorIdx, checked),
				].join("\n"),
			};
		}
		return {
			title: "pingd setup — zsh",
			html: [
				`${PROMPT}pingd setup`,
				"",
				renderSetupBanner(),
				"",
				committedMem,
				"",
				`${green("✓")} ${b("Models:")} ${cyan("qwen4-35b-a3b (14.0gb), inkling-2-mini (8.9gb)")}`,
			].join("\n"),
		};
	}

	// -------------------------------------------------- 02 · QUICK DOWNLOAD (5400 .. 9400)
	if (t < 9400) {
		const dt = t - 5400;
		const header = [
			`${PROMPT}pingd setup`,
			`${green("✓")} ${b("macOS GPU memory:")} ${cyan("20 GB for ping · 4 GB for macOS & apps")}`,
			`${green("✓")} ${b("Models:")} ${cyan("qwen4-35b-a3b (14.0gb), inkling-2-mini (8.9gb)")}`,
			"",
		];

		if (dt < 700) {
			const p = (dt / 700) * 100;
			return {
				title: "pingd setup — zsh",
				html: [
					...header,
					`${cyan(spin)} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
					`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro · 24 GB RAM · 312 GB free`,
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
				title: "pingd setup — zsh",
				html: [
					...header,
					`${cyan(spin)} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
					`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro · 24 GB RAM · 312 GB free`,
					`  ${green("✓")} ${dim("Runtime ")}  LookAtMyQuant (mlx)`,
					`  ${cyan(spin)} ${dim("Model   ")}  Qwen4-35B-A3B LAMQ 14.0 GB (~14.0 GB RAM)`,
					`  ${gray("○")} ${dim("Server  ")}  ${dim("local cache")}`,
					"",
					`  ${renderBar(p)} ${b(p.toFixed(1).padStart(5) + "%")}  ${cyan(`${doneGb.toFixed(1)} GB / 21.9 GB · 684 MB/s · ETA ${eta}s · ${fileIdx}/5`)}`,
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
				title: "pingd setup — zsh",
				html: [
					...header,
					`${cyan(spin)} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
					`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro · 24 GB RAM · 312 GB free`,
					`  ${green("✓")} ${dim("Runtime ")}  LookAtMyQuant (mlx)`,
					`  ${cyan(spin)} ${dim("Model   ")}  Inkling-2-Mini LAMQ 8.9 GB + drafter (~9.7 GB RAM)`,
					`  ${gray("○")} ${dim("Server  ")}  ${dim("local cache")}`,
					"",
					`  ${renderBar(p)} ${b(p.toFixed(1).padStart(5) + "%")}  ${cyan(`${doneGb.toFixed(2)} GB / 9.03 GB · 718 MB/s · ${files}/4`)}`,
					`  ${dim("↳")} ${dim(fileName)}`,
				].join("\n"),
			};
		}

		return {
			title: "zsh",
			html: [
				...header,
				`${green("●")} ${b("ping")} ${dim("v0.1.2")}  ${dim("lamq/mlx")}`,
				`  ${green("✓")} ${dim("Hardware")}  Apple M4 Pro · 24 GB RAM · 281 GB free`,
				`  ${green("✓")} ${dim("Runtime ")}  LookAtMyQuant (mlx)`,
				`  ${green("✓")} ${dim("Model   ")}  Downloaded 2 models`,
				"",
				dim("macOS GPU limit configured: 20 GB for ping · 4 GB for macOS & apps."),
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
				title: "zsh",
				html: `${PROMPT}${typeSlice("pingd", dt / 420)}${cursor}`,
			};
		}
		return {
			title: "pingd — zsh",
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
		const dt = t - 12000;
		if (dt < 1300) {
			const sec = (dt / 1000).toFixed(1);
			return {
				title: "pingd — zsh",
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
				title: "pingd — zsh",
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
				title: "pingd — zsh",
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
			title: "pingd — zsh",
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
		const dt = t - 17000;
		const baseHistory: ReqRow[] = [
			{ id: 3, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "pine-swarm", state: "done", code: 200, elapsed: "1.1s" },
			{ id: 2, method: "POST", path: "/v1/chat/completions", stream: true, model: "inkling-2-mini", client: "cursor", state: "done", code: 200, elapsed: "1.4s" },
		];

		if (dt < 1150) {
			const s4 = ((dt + 400) / 1000).toFixed(1);
			const s5 = (dt / 1000).toFixed(1);
			return {
				title: "pingd — zsh",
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

		if (dt < 2550) {
			const s5 = ((dt - 1150) / 1000 + 1.1).toFixed(1);
			return {
				title: "pingd — zsh",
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
				title: "pingd — zsh",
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

		const swappingBack = dt < 5550;
		const done8 = dt >= 6050;
		return {
			title: "pingd — zsh",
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
	const dt = t - 23400;
	const unloaded = dt >= 750;
	return {
		title: "pingd — zsh",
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
	const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
	// Start on the same active request as the still image, then play the full loop.
	let elapsed = 14700;
	let visible = true;
	let lastNow = performance.now();
	let lastHtml = "";

	const paint = () => {
		const f = renderFrame(elapsed);
		if (f.html !== lastHtml) {
			screen.innerHTML = f.html;
			lastHtml = f.html;
		}
		if (titleEl && titleEl.textContent !== f.title) titleEl.textContent = f.title;
	};

	const tick = (now: number) => {
		const dt = Math.min(100, Math.max(0, now - lastNow));
		lastNow = now;
		if (!reduced && visible) {
			elapsed = (elapsed + dt) % TOTAL_MS;
			paint();
		}
		requestAnimationFrame(tick);
	};

	new IntersectionObserver(
		([entry]) => {
			visible = Boolean(entry?.isIntersecting);
			lastNow = performance.now();
		},
		{ threshold: 0.1 },
	).observe(root);

	const zoom = document.querySelector<HTMLButtonElement>("[data-zoom]");
	if (zoom) {
		zoom.hidden = false;
		zoom.addEventListener("click", () => {
			const enlarged = root.classList.toggle("zoomed");
			zoom.setAttribute("aria-pressed", String(enlarged));
			screen.scrollLeft = 0;
		});
	}

	paint();
	if (!reduced) requestAnimationFrame(tick);
}

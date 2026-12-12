import { mountMacShell } from "./terminal";

const still = matchMedia("(prefers-reduced-motion: reduce)");

// ---- scroll-driven motion (CSS scroll timelines with JS fallback) ----

const FOLLOW: Array<[string, "page" | "top" | "arrive" | "enter"]> = [
	[".hatch .fill", "page"],
	[".crop", "top"],
	[".mac-window", "arrive"],
	[".stats li", "enter"],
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

// ---- copy buttons ----

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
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

// ---- 03 · Install card (OS detection + latest GitHub release) ----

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

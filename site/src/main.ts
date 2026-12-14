import { landscape } from './landscape';
import { terminal } from './terminal';

function install() {
	const panel = document.querySelector<HTMLElement>('#installer')!;
	const windows = panel.querySelector<HTMLInputElement>('[value="win"]')!;
	const status = panel.querySelector<HTMLElement>('.copy-status')!;
	if (/Windows/.test(navigator.userAgent)) windows.checked = true;
	let timer = 0, action = 0;
	function reset() {
		clearTimeout(timer);
		status.textContent = '';
		action++;
	}
	panel.addEventListener('change', reset);
	for (const button of panel.querySelectorAll('button')) {
		button.hidden = false;
		button.onclick = async () => {
			reset();
			const current = action;
			const row = button.parentElement!;
			const code = [...row.querySelectorAll('code')].find(el => el.getClientRects().length)!;
			try {
				await navigator.clipboard.writeText(code.textContent!);
				if (current !== action) return;
				status.textContent = 'Copied';
			} catch {
				if (current !== action) return;
				getSelection()?.selectAllChildren(code);
				status.textContent = 'Command selected. Copy it manually.';
			}
			status.style.bottom = `${panel.offsetHeight - row.offsetTop}px`;
			timer = window.setTimeout(reset, 1800);
		};
	}
}

function animate() {
	const scene = landscape(document.querySelector<HTMLElement>('.landscape')!);
	const shell = terminal();
	const playback = document.querySelector<HTMLButtonElement>('.playback')!;
	const replay = document.querySelector<HTMLButtonElement>('#replay')!;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');
	let paused = reduced.matches;
	let time = 0, demoStart = paused ? -17.7 : 0, last = 0, frame = 0;
	function tick(now: number) {
		const dt = Math.min(64, now - last) / 1000;
		last = now;
		const previous = time;
		time += dt;
		scene.tick(dt);
		if (Math.floor(previous * 10) !== Math.floor(time * 10)) shell(time - demoStart);
		frame = requestAnimationFrame(tick);
	}
	function sync() {
		cancelAnimationFrame(frame);
		last = performance.now();
		scene.follow(!paused && !reduced.matches && !document.hidden, reduced.matches);
		playback.setAttribute('aria-label', paused ? 'Resume animations' : 'Pause animations');
		playback.querySelector('path')!.setAttribute('d', paused ? 'M3 2v12l11-6Z' : 'M4 2h3v12H4zm5 0h3v12H9z');
		shell(time - demoStart);
		if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
	}
	playback.hidden = replay.hidden = false;
	playback.onclick = () => { paused = !paused; sync(); };
	replay.onclick = () => { demoStart = time; paused = false; sync(); };
	reduced.onchange = () => { paused = reduced.matches; sync(); };
	document.addEventListener('visibilitychange', sync);
	sync();
}

install();
animate();

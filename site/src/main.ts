import { landscape } from './landscape';
import { terminal } from './terminal';

function install() {
	const link = document.querySelector<HTMLAnchorElement>('#install')!;
	const panel = document.querySelector<HTMLElement>('#installer')!;
	// Keep the documentation link if the browser lacks native popovers.
	if (!panel.showPopover) return;
	panel.hidden = false;
	const trigger = document.createElement('button');
	trigger.id = link.id;
	trigger.className = link.className;
	trigger.popoverTargetElement = panel;
	trigger.append(...link.childNodes);
	link.replaceWith(trigger);
	const buttons = panel.querySelectorAll<HTMLButtonElement>('.os button');
	const command = panel.querySelector<HTMLElement>('#command')!;
	const host = panel.querySelector<HTMLElement>('#host')!;
	const copy = panel.querySelector<HTMLButtonElement>('#copy')!;
	let reset: number;
	function pick(os: string) {
		for (const button of buttons) button.setAttribute('aria-pressed', String(button.value === os));
		const base = 'https://raw.githubusercontent.com/pmndre/ping/main/install';
		host.textContent = os === 'win' ? 'PowerShell' : 'your terminal';
		command.textContent = os === 'win' ? `irm ${base}.ps1 | iex` : `curl -fsSL ${base}.sh | sh`;
		copy.textContent = 'Copy command';
	}
	for (const button of buttons) button.onclick = () => pick(button.value);
	pick(/Windows/.test(navigator.userAgent) ? 'win' : 'unix');
	copy.onclick = async () => {
		clearTimeout(reset);
		try {
			await navigator.clipboard.writeText(command.textContent!);
			copy.textContent = 'Copied';
		} catch {
			getSelection()?.selectAllChildren(command);
			copy.textContent = 'Copy the selected command';
		}
		reset = window.setTimeout(() => { copy.textContent = 'Copy command'; }, 2000);
	};
	function position() {
		const box = trigger.getBoundingClientRect();
		const below = box.bottom + 10, above = box.top - panel.offsetHeight - 10;
		const room = innerHeight - panel.offsetHeight;
		const top = below < room - 12 ? below : above > 12 ? above : room / 2;
		panel.style.top = `${Math.round(top)}px`;
		panel.style.left = `${Math.min(box.left, (innerWidth - panel.offsetWidth) / 2)}px`;
	}
	panel.addEventListener('beforetoggle', event => {
		if ((event as ToggleEvent).newState === 'open') requestAnimationFrame(position);
	});
	panel.addEventListener('toggle', () => {
		if (panel.matches(':popover-open')) panel.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
	});
	window.addEventListener('resize', () => { if (panel.matches(':popover-open')) position(); });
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

// A condensed version of pingd's ANSI output. All times and clients are
// fictional; nothing in the preview touches a local or remote endpoint.
const frames = [...'⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'];
// Fallback fonts give the spinner, ticks and arrows different advances.
// Reserve one terminal cell for each, including the blank selection cursor.
const cell = (glyph: string) => `<span class="cell">${glyph}</span>`;
const ok = `<b>${cell('✓')}</b>`;
const pointer = `<em>${cell('❯')}</em>`;
const prompt = `<em>~</em> ${pointer} pingd`;
const endpoint = 'http://127.0.0.1:7464/v1';
const models = ['Qwen4-35B-A3B', 'Inkling-2-Mini'];
const header = '<strong>ping</strong> <i>v0.1.3  lamq/mlx</i>';
const field = (key: string, text: string, icon = ok) => `  ${icon} <i>${key.padEnd(8)}</i>  ${text}`;

function setup(t: number, short: boolean, spin: string) {
	const lines = [
		prompt, '',
		'<strong>ping</strong> <em>setup</em>  <i>·  Apple M4 Pro · 24 GB RAM</i>', '',
	];
	if (t < 2.25) {
		const index = t < 1.05 ? 0 : 1;
		lines.push('<em>?</em> <strong>macOS GPU memory limit:</strong>',
			...['macOS default', 'Balanced (4 GB for OS)', 'High (2 GB for OS)'].map((name, i) =>
				`  ${i === index ? `${pointer} <em>${name.padEnd(23)}</em>` : `  ${name.padEnd(23)}`} <i>${18 + i * 2} GB for ping</i>`),
			'', `  <i>Top model pick:</i> <b>Qwen4-35B-A3B ${index ? '14.0' : '11.8'} GB</b>`, '',
			'  <i>↑/↓ move · Enter continue</i>');
	} else if (t < 6.1) {
		const index = t < 3.4 ? 0 : t < 3.98 ? 1 : 2;
		const second = t >= 4.68;
		lines.push(`${ok} <i>GPU memory</i>  20 GB for ping · 4 GB for OS`, '',
			'<em>?</em> <strong>Select models to install or remove:</strong>');
		['14.0', '11.8', ' 8.9', ' 5.4'].forEach((gb, i) => {
			const checked = i === 0 || (i === 2 && second);
			const label = `${models[i >> 1].padEnd(15)} ${gb} GB build`;
			const checkbox = checked ? `<b>[${cell('✓')}]</b>` : '<i>[ ]</i>';
			lines.push(`  ${i === index ? pointer : ' '} ${checkbox} ${i === index ? `<em>${label}</em>` : label}${!short && i % 2 === 0 ? '  <b>(recommended)</b>' : ''}`);
		});
		lines.push('', '  <i>↑/↓ move · Space toggle · Enter commit</i>');
	} else {
		const progress = Math.min(1, (t - 6.1) / 3.7);
		const done = progress >= 1;
		const size = short ? 18 : 28;
		const n = Math.round(progress * size);
		lines.push(`${ok} <i>GPU memory</i>  20 GB for ping · 4 GB for OS`,
			`${ok} <i>Runtime   </i>  LookAtMyQuant (mlx)`, '',
			`${progress >= .7 ? ok : spin} ${models[0]} <i>· 21.9 GB on disk</i>`,
			`${done ? ok : progress >= .7 ? spin : `<i>${cell('○')}</i>`} ${models[1]} <i>· 9.1 GB on disk</i>`, '',
			`  <em>${'━'.repeat(n)}</em><i>${'─'.repeat(size - n)}</i>  <strong>${Math.floor(progress * 100)}%</strong>`,
			'', done ? `${ok} <i>Starting the scheduler…</i>` : `<em>${spin}</em> <i>Downloading model weights…</i>`);
	}
	return lines;
}

// [arrival, start of loading, first token, completion] in demo seconds.
const requests = [
	{ client: 'pine-agent', start: 14, load: 14, run: 15.4, end: 18.1, model: 1 },
	{ client: 'cursor', start: 16, load: 16, run: 16, end: 19, model: 1 },
	{ client: 'pine-coder', start: 17.4, load: 19, run: 20.5, end: 23.8, model: 0 },
	{ client: 'openai-sdk', start: 21.1, load: 21.1, run: 21.1, end: 22.6, model: 0 },
];
function daemon(t: number, short: boolean, spin: string) {
	const recent = requests.filter(r => t >= r.start);
	const current = recent.filter(r => t >= r.load).at(-1);
	const active = recent.filter(r => t >= r.load && t < r.end).length;
	const queued = recent.length && t < recent.at(-1)!.load;
	const idle = !current || t >= 26;
	const loading = current && t < current.run;
	const model = idle ? '<mark>idle (0 GB loaded)</mark>' : `${models[current.model]} <i>${current.model ? '8.9 GB' : '14.0 GB'}</i>`;
	const waiting = t >= 26 ? '<mark>15 min idle</mark>' : '<i>idle</i>';
	const clients = active ? `<em>${active} active</em>${queued ? ' <mark>· 1 queued</mark>' : ''}` : waiting;
	const status = idle ? `<mark>${cell('●')}</mark>` : loading ? `<em>${spin}</em>` : `<b>${cell('●')}</b>`;
	const lines = [
		prompt, '', `${status} ${header}`,
		field('Hardware', 'Apple M4 Pro · 24 GB RAM' + (short ? '' : ' · 281 GB free')),
		field('Runtime', 'LookAtMyQuant (mlx)'),
		field('Model', model, loading ? `<em>${spin}</em>` : ok),
		field('Server', idle ? `<mark>${endpoint}</mark>` : `<em>${endpoint}</em>`), '',
		`  <i>Clients</i>  ${clients} <i>· ${recent.length} request${recent.length === 1 ? '' : 's'}</i>`,
	];
	for (const r of recent.reverse()) {
		const done = t >= r.end;
		const state = done ? '<b>200</b>' : t < r.load ? '<mark>queued</mark>' : t < r.run ? '<mark>loading</mark>' : '<em>running</em>';
		const duration = (Math.min(t, r.end) - r.start).toFixed(1);
		const route = short ? '' : ' POST /v1/chat/completions ';
		lines.push(`   ${done ? ok : `<em>${spin}</em>`} ${route} ${r.client.padEnd(11)} ${state} <i>· ${duration}s</i>`);
	}
	if (!recent.length) lines.push('', '  <i>Ready:</i> Qwen4-35B-A3B, Inkling-2-Mini', '  <i>Loads on request · idle unload: 15m</i>');
	return lines;
}

export function terminal() {
	const output = document.querySelector<HTMLElement>('#output')!;
	let previous = '', short = true;
	const compact = matchMedia('(max-width: 900px) and (max-height: 915px)');
	const render = (seconds: number) => {
		const t = seconds % 30;
		const spin = cell(frames[Math.floor(t * 10) % frames.length]);
		const lines = t < 10.7 ? setup(t, short, spin) : daemon(t, short, spin);
		if (compact.matches) {
			// Drop two spacer rows without removing any output on short screens.
			lines.splice(t < 10.7 ? 3 : 7, 1);
			lines.splice(1, 1);
		}
		const html = lines.join('\n');
		if (html === previous) return;
		previous = html;
		output.innerHTML = html;
	};
	let elapsed = 0;
	const fit = () => { output.toggleAttribute('data-compact', compact.matches); render(elapsed); };
	compact.onchange = fit;
	fit();
	new ResizeObserver(([entry]) => {
		short = entry.contentRect.width < parseFloat(getComputedStyle(output).fontSize) * 37;
		render(elapsed);
	}).observe(output);
	return (seconds: number) => { elapsed = seconds; render(seconds); };
}

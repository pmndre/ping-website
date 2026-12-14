// Logical pixels throughout. Cache the nebulae and planet; only the lights,
// spiral galaxies and traffic need to move between frames.
type Brush = CanvasRenderingContext2D;
const { sin, cos, sqrt, abs, min, max, round, floor, PI } = Math;
const tau = 2 * PI;
export function random(seed: number) {
	return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
export function layer(w: number, h: number): Brush {
	const canvas = document.createElement('canvas');
	canvas.width = round(w);
	canvas.height = round(h);
	return canvas.getContext('2d')!;
}
function point(c: Brush, x: number, y: number, color: string, alpha = 1) {
	c.globalAlpha = alpha;
	c.fillStyle = color;
	c.fillRect(round(x), round(y), 1, 1);
}
export function glow(c: Brush, x: number, y: number, radius: number, color: string) {
	const light = c.createRadialGradient(x, y, 0, x, y, radius);
	light.addColorStop(0, color);
	light.addColorStop(1, color.slice(0, 7) + '00');
	c.fillStyle = light;
	c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const field = Float32Array.from({ length: 65536 }, random(427));
export function noise(x: number, y: number) {
	const i = floor(x), j = floor(y), u = x - i, v = y - j;
	const p = (i + j * 256) & 65535;
	return mix(mix(field[p], field[(p + 1) & 65535], u),
		mix(field[(p + 256) & 65535], field[(p + 257) & 65535], u), v);
}

function night(c: Brush, w: number, h: number) {
	const bg = c.createLinearGradient(0, 0, 0, h);
	bg.addColorStop(0, '#020314');
	bg.addColorStop(.39, '#060f30');
	bg.addColorStop(.72, '#0d2058');
	bg.addColorStop(1, '#172d8d');
	c.fillStyle = bg;
	c.fillRect(0, 0, w, h);
	// A broken dust lane climbs out of the valley, avoiding the text column.
	const img = c.getImageData(0, 0, w, h);
	const rand = random(57);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const i = (y * w + x) * 4;
			const u = x / w, v = y / h;
			const a = x + .6 * y, b = y + .64 * x;
			const gas = noise(a / 98, b / 53) + .53 * noise(a / 35, b / 20) + .28 * noise(a / 16, b / 9) + .2 * noise(a / 6, b / 4);
			const edge = abs(v + u * 1.56 - 1.24 + .43 * (gas - 1));
			const dust = max(0, 1 - edge * 2.65) ** 2 * min(1, u * 2) * min(1, (1 - v) * 6);
			const cloud = dust * max(0, gas - .58 + .26 * (rand() - .5));
			const warmth = noise(a / 72, b / 52 + 8);
			img.data[i] += cloud * (6 + 74 * warmth);
			img.data[i + 1] += cloud * (15 + 19 * (1 - warmth));
			img.data[i + 2] += cloud * 80 + rand() * 2;
		}
	}
	c.putImageData(img, 0, 0);
}

// Render the curved cloud belts by projecting latitude onto a sphere. The
// upper half of the tilted ring goes behind the limb; the lower crosses it.
function saturn(c: Brush, x: number, y: number, r: number) {
	const rand = random(1832);
	const colors = ['#122053','#182862','#263778','#384788','#505b9c','#7769a4','#ab7cac','#e697ae','#ffb79f','#ffdaac','#fff3cd'];
	const rings = ['#6975b4','#9299dd','#c6b5e0','#f5c6ce','#ffdfc5'];
	const tilt = -.38;
	glow(c, x, y, r * 1.65, '#7885ff46');
	for (let j = -r - 1; j <= r + 1; j++) {
		for (let i = -r * 2; i <= r * 2; i++) {
			const a = (i * cos(tilt) + j * sin(tilt)) / r;
			const b = (j * cos(tilt) - i * sin(tilt)) / r;
			const rr = sqrt(a * a + b * b), ring = sqrt(a * a + b * b * 32);
			if (rr <= 1) {
				const z = sqrt(1 - rr * rr);
				const lat = (b + z * .165) * r;
				const belt = noise(a * 1.7, lat / 5) * 1.3 + noise(a * 4, lat / 1.7) * .65;
				const light = -a * .54 - b * .79 - z * .29;
				const idx = 1.9 + 7 * max(0, light) + light + belt * (light + .85) + .5 * rand();
				const rim = rr > 1 - .92 / r;
				point(c, x + i, y + j, colors[min(10, max(0, floor(idx + (rim ? 2.4 : 0))))]);
			}
			if ((rr > 1 || b > 0) && ring >= 1.19 && ring < 1.98) {
				const lit = a > .8 && a < 1.52 && b < -.06 ? .35 : 1;
				const band = ring < 1.33 ? .28 : ring < 1.58 ? .94 : ring < 1.69 ? .09 : ring < 1.85 ? .69 : ring < 1.93 ? .03 : .53;
				const idx = floor(4 * band + rand() * 1.2);
				point(c, x + i, y + j, rings[min(4, idx)], lit * band);
			}
		}
	}
	c.globalAlpha = 1;
}

// Multiple arms of clustered dust and hot stars, viewed at an inclination.
function galaxy(r: number, tilt: number) {
	const rand = random(8137);
	const g = layer(2 * r, 2 * r);
	const jitter = () => rand() + rand() + rand() - 1.5;
	g.globalCompositeOperation = 'lighter';
	for (let i = 0; i < r * r * 1.9; i++) {
		const distance = rand() ** .93;
		const angle = distance * 7.5 + (i % 2) * PI + jitter() * .48;
		const dx = distance * cos(angle) + .043 * jitter();
		const dy = distance * sin(angle) * .49 + .042 * jitter();
		const x = r + (dx * cos(tilt) - dy * sin(tilt)) * r;
		const y = r + (dx * sin(tilt) + dy * cos(tilt)) * r;
		const color = distance < .13 ? '#ffd1b0' : rand() < .23 ? '#d295fa' : '#699eff';
		point(g, x, y, color, (1 - distance) * (rand() < .012 ? .46 : .023));
	}
	g.globalAlpha = 1;
	glow(g, r, r, r * .3, '#ffac8a55');
	return g.canvas;
}

const shuttle = [
	'   po',
	'   swo           wwww',
	'   swwp       wwccccco',
	'  owwwwwppppwwpsddsswwwww',
	'  ddswwwwwwwwwwwwwwwwwwwwwp',
	' cwwppssooooppppppssssssdd',
	'  dddsswwwppppssssdddd',
	'     dswwssdd',
	'    pswpdd',
	'   ppsd',
];
function sprite() {
	const colors: Record<string, string> = { p: '#fd8557', o: '#ffe8ad', w: '#edffff', c: '#7ffffc', d: '#101b44', s: '#697eb2' };
	const g = layer(28, 10);
	shuttle.forEach((row, y) => [...row].forEach((key, x) => {
		if (key !== ' ') point(g, x, y, colors[key]);
	}));
	return g.canvas;
}
function ship(c: Brush, craft: HTMLCanvasElement, x: number, y: number, size: number, t: number, reverse: boolean) {
	c.save();
	c.translate(round(x), round(y));
	if (reverse) c.scale(-1, 1);
	const length = 14 + 3 * sin(t * 27);
	for (let i = 0; i < length * 4; i++) {
		const glow = max(0, 1 - i / length);
		point(c, -i, 5 * size, i < 7 ? '#fff2bc' : '#92faff', .76 * glow + .22 * (1 - i / (4 * length)));
	}
	c.globalAlpha = 1;
	glow(c, 0, 5 * size, 10 * size, '#38efff88');
	c.drawImage(craft, 0, 0, round(28 * size), round(10 * size));
	c.restore();
}
function meteor(c: Brush, x: number, y: number, length: number, phase: number) {
	if (phase >= 1) return;
	for (let i = 0; i < length; i++) {
		const d = length * 2.5 * phase - i;
		point(c, x - d, y + d * .5, i < 4 ? '#fffcec' : '#99daff', sin(PI * phase) * (1 - i / length) ** 2);
	}
	c.globalAlpha = 1;
}

export function sky(c: Brush, w: number, h: number, horizon: number, dawn: number, mobile: boolean) {
	night(c, w, horizon);
	const sunrise = c.createLinearGradient(0, horizon, 0, dawn);
	sunrise.addColorStop(0, '#172d8d');
	sunrise.addColorStop(.44, '#2660b7');
	sunrise.addColorStop(.68, '#47b4e1');
	sunrise.addColorStop(.82, '#96dbee');
	sunrise.addColorStop(.95, '#ffcb9d');
	sunrise.addColorStop(1, '#ffb398');
	c.fillStyle = sunrise;
	c.fillRect(0, horizon, w, h - horizon);
	const rand = random(541);
	const px = round(w * (mobile ? .816 : .461));
	const py = round(h * (mobile ? .148 : .157));
	const r = round(min(w * (mobile ? .074 : .062), h * (mobile ? .055 : .10)));
	const clouds = (mobile ? [[.41, .046, .085, -.45], [.04, .32, .042, .4]] : [[.685, .078, .094, -.44], [.033, .394, .045, .54]])
		.map(([u, v, scale, tilt]) => ({ img: galaxy(round(w * scale), tilt), x: u * w, y: v * h }));
	const twinkles: { x: number; y: number; color: string; alpha: number; big: boolean; phase: number; rate: number }[] = [];
	for (let i = 0; i < w * horizon / 146; i++) {
		const x = floor(rand() * w), y = floor(rand() * horizon * 1.17);
		if ((x - px) ** 2 + (y - py) ** 2 < (r + 1) ** 2) continue;
		const alpha = max(0, min(1, (1.16 - y / horizon) * 3.8));
		const color = rand() < .15 ? '#ffceb1' : rand() < .6 ? '#a3d5ff' : '#fcffff';
		const strength = rand() ** 4;
		if (strength > .77) {
			twinkles.push({ x, y, color, alpha, big: strength > .971, phase: rand() * tau, rate: .9 + rand() * 1.6 });
		} else point(c, x, y, color, alpha * (.06 + strength * .8));
	}
	c.globalAlpha = 1;
	saturn(c, px, py, r);
	// A tiny moon travels behind the planet on the far half of its orbit.
	const radius = max(2, round(r * .093));
	const moon = layer(2 * radius + 1, 2 * radius + 1);
	for (let i = -radius; i <= radius; i++) {
		for (let j = -radius; j <= radius; j++) {
			if (i * i + j * j > radius * radius) continue;
			const phase = (i + j) / radius + rand() * .2;
			point(moon, radius + i, radius + j, phase < -.56 ? '#ffd7b6' : phase < -.2 ? '#a08bbc' : '#484885');
		}
	}
	return (ctx: Brush, t: number) => {
		ctx.globalCompositeOperation = 'lighter';
		for (const { img, x, y } of clouds) {
			ctx.drawImage(img, round(x - img.width / 2 + sin(t * .071) * 6), round(y - img.height / 2 + sin(t * .105) * 2));
		}
		ctx.globalCompositeOperation = 'source-over';
		for (const s of twinkles) {
			const flash = (.5 + .5 * sin(t * s.rate + s.phase)) ** 3;
			point(ctx, s.x, s.y, s.color, (.32 + .68 * flash) * s.alpha);
			if (s.big) {
				ctx.globalAlpha = (.12 + flash * .72) * s.alpha;
				ctx.fillRect(s.x - 1, s.y, 3, 1);
				ctx.fillRect(s.x, s.y - 2, 1, 5);
				glow(ctx, s.x, s.y, 6, '#74d5ff68');
			}
		}
		ctx.globalAlpha = 1;
		const angle = t * .069 + 2.75;
		const dx = cos(angle) * 1.42, dy = sin(angle) * .64 + dx * .46;
		if (sin(angle) > 0 || dx * dx + dy * dy > 1) {
			ctx.drawImage(moon.canvas, round(px + dx * r) - radius, round(py + dy * r) - radius);
		}
		meteor(ctx, w * .39, h * .01, w * .083, (t + 5) % 7.8);
		meteor(ctx, w * .92, h * .07, w * .075, (t + 3) % 10.3);
		meteor(ctx, w * .53, h * .35, w * .065, (t + 8) % 14.3);
	};
}

export function traffic(w: number, lane: number, scale: number, reverse: boolean) {
	const craft = sprite();
	return (ctx: Brush, t: number) => {
		if (reverse) {
			ship(ctx, craft, (1.13 - (t / 58 + .25) % 1 * 1.3) * w, lane + 4 * cos(t * .38), scale * .65, t, true);
			return;
		}
		const lead = ((.42 + t / 41) % 1 * 1.24 - .12) * w;
		ship(ctx, craft, lead, lane + sin(t * .41) * 2, scale, t, false);
		ship(ctx, craft, lead - 43 * scale, lane + 10 * scale + sin(t * .4) * 2, scale * .64, t + .5, false);
	};
}

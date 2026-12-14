// A 540-unit tall scene. All brushes paint integer runs, including the roof,
// antenna and dish. The skyline is recomposed for the available width.
import { layer, noise, random } from './sky';

type Brush = CanvasRenderingContext2D;
type Rand = () => number;
export type View = { w: number; h: number; Y: (y: number) => number; scale: number };
const { sin, cos, abs, floor, round, min, max, sqrt, PI } = Math;
const clamp = (n: number, a: number, b: number) => max(a, min(b, n));
export function box(c: Brush, color: string, x: number, y: number, w = 1, h = 1) {
	c.fillStyle = color;
	c.fillRect(round(x), round(y), round(w), round(h));
}
function line(c: Brush, color: string, x: number, y: number, u: number, v: number, width = 1) {
	const steps = max(1, abs(u - x), abs(v - y));
	for (let i = 0; i <= steps; i++) box(c, color, x + (u - x) * i / steps, y + (v - y) * i / steps, width);
}
function profile(points: number[], u: number) {
	let j = 2;
	while (j < points.length - 2 && u > points[j]) j += 2;
	const t = (u - points[j - 2]) / (points[j] - points[j - 2]);
	return points[j - 1] + t * (points[j + 1] - points[j - 1]);
}

const ridges = [
	[0,365,.066,372,.133,345,.18,374,.224,361,.262,385,.29,370,.327,394,.361,375,.374,382,.397,369,.43,393,.45,385,.47,397,.506,381,.522,394,.55,371,.592,398,.622,383,.639,386,.674,360,.707,386,.74,367,.784,389,.83,344,.867,376,.91,350,1,380],
	[0,333,.021,309,.044,335,.06,331,.077,345,.096,327,.119,351,.138,345,.17,371,.197,349,.232,381,.248,376,.275,390,.31,369,.322,372,.338,385,.366,395,.403,377,.447,409,.468,405,.499,421,.546,403,.572,409,.616,382,.632,395,.66,374,.698,397,.732,373,.751,379,.78,361,.799,368,.831,339,.855,358,.893,322,.908,330,.922,344,.965,313,.99,328,1,323],
];
const rock = [
	['#3564a5','#457cbc','#5895cc','#70acda','#8fc8e8','#aedcf6','#ffd8ad','#ffe8c6'],
	['#193579','#284788','#3465ab','#407fc8','#68afe9','#9edfff','#f5c4a2','#ffe1b2'],
];

export function mountains(c: Brush, { w, Y, scale }: View) {
	const rand = random(145);
	// Thin stacks of wind-sheared clouds above the high passes.
	for (let i = 0; i < 33; i++) {
		const u = rand();
		const y = Y(368 - abs(u - .5) * 92 + rand() * 26);
		const length = (18 + rand() * 89) * scale;
		const slope = (u - .5) * -.24;
		for (let x = 0; x < length; x++) {
			const dy = round(noise(x / 15, i) * 3 + slope * x);
			if (rand() < .34) continue;
			box(c, '#ffd5b59c', u * w + x, y + dy, 2);
			if (rand() < .3) box(c, '#fba5ac70', u * w + x + 2, y + dy - 2, 4);
		}
	}
	// A shaded rock plane splits each summit. Snow clings in broken couloirs
	// that diverge from the crest; only the sunward edges catch peach light.
	for (const [k, range] of ridges.entries()) {
		const palette = rock[k];
		const top = (x: number) => Y(profile(range, x / w)) + (noise(x / 14, k + 8) - .5) * 9 + (noise(x / 3, k) - .5) * 4 + (noise(x, k) - .5) * 2;
		for (let x = 0; x < w; x++) {
			const start = round(top(x));
			const side = x < w / 2 ? 1 : -1;
			const slope = clamp((top(x + 5) - top(x - 5)) / 8, -1, 1);
			const snow = max(0, (Y(k ? 406 : 414) - start) * .48);
			for (let y = start; y <= Y(451); y++) {
				const d = y - start;
				const q = x - side * y * .93 + noise(x / 16, y / 19) * 9;
				const ribs = noise(q / 11, y / 22 + k) * .47 + noise(q / 3, y / 9) * .38 + rand() * .15;
				const facet = ribs + slope * side * .21 * Math.exp(-d / (22 * scale));
				let tone = facet < .4 ? 0 : facet < .65 ? 1 : 2;
				if (d < snow * (ribs * 2.3 - .54 + .16 * slope * side) || d < 1.7) {
					tone = facet < .37 ? 3 : facet < .58 ? 4 : 5;
					if (facet > .61 && d < snow * (facet - .54) * .77 + 1.3) tone = facet > .85 ? 7 : 6;
				}
				box(c, palette[tone], x, y);
			}
		}
	}
	const hills = [
		[0,357,.05,369,.08,363,.166,397,.216,386,.286,412,.346,401,.401,415,.454,412,.524,430,.6,410,.654,407,.687,395,.724,399,.79,385,.862,391,.936,355,1,366],
		[0,366,.063,388,.105,379,.186,407,.25,396,.347,419,.413,423,.474,434,.566,443,.678,419,.737,411,.778,415,.827,396,.862,400,.962,363,1,356],
	];
	for (const [k, range] of hills.entries()) {
		const colors = k ? ['#123762','#174877','#175586','#216994'] : ['#245594','#3067a7','#387ab2','#4e91ca'];
		for (let x = 0; x < w; x++) {
			const top = Y(profile(range, x / w)) + round(5 * noise(x / 14, k) - 3);
			const height = round((1 + rand() * (3 + k * 3)) * scale);
			box(c, colors[1], x, top - height, 1, height + 1);
			if (height > 3) box(c, colors[1], x - 1, top - 2, 3, 3);
			for (let y = top; y <= Y(451); y += 2) {
				const shade = noise((x + .8 * y) / 18, y / 14) + rand() * .36;
				box(c, colors[clamp(floor(shade * 3), 0, 3)], x, y, 1, 3);
			}
		}
	}
	const mist = c.createLinearGradient(0, Y(388), 0, Y(450));
	mist.addColorStop(0, '#8ddcff00');
	mist.addColorStop(1, '#81d8ff85');
	c.fillStyle = mist;
	c.fillRect(0, Y(388), w, Y(452) - Y(388));
}

export function lake({ w, h, Y, scale }: View) {
	const rand = random(8632), horizon = Y(439), depth = h - horizon;
	const c = layer(w, depth);
	const blue = c.createLinearGradient(0, 0, 0, depth);
	blue.addColorStop(0, '#9be0ff');
	blue.addColorStop(.38, '#61c7f6');
	blue.addColorStop(1, '#2462bd');
	c.fillStyle = blue;
	c.fillRect(0, 0, w, depth);
	for (let y = 0; y < depth; y++) {
		const z = y / depth;
		const center = w * (.544 + .023 * sin(z * 7) + .01 * rand());
		const half = w * (.048 + rand() * .056 + z * .04);
		const sunset = c.createLinearGradient(center - half, 0, center + half, 0);
		sunset.addColorStop(0, '#ffe9b400');
		sunset.addColorStop(.38, '#ffcca4');
		sunset.addColorStop(.56, '#ffe3b8');
		sunset.addColorStop(1, '#ffe4cd00');
		c.fillStyle = sunset;
		c.globalAlpha = 1 - z * .67;
		c.fillRect(0, y, w, 1);
	}
	c.globalAlpha = 1;
	const shore = layer(w, h - Y(340));
	shore.translate(0, -Y(340));
	const windows: {
		x: number; y: number; bottom: number; color: string; width: number;
		reflection: number; phase: number; period: number; lit: number; shimmer: number;
	}[] = [];
	const lampRand = random(5749);
	const banks = [
		[0,376,.15,405,.26,403,.364,424,.426,423,.516,437,.588,441],
		[.458,453,.527,448,.653,430,.7,421,.743,416,.866,382,1,366],
		[0,384,.117,394,.276,426,.359,438,.425,452,.493,463,.538,473],
		[.676,481,.727,474,.788,451,.853,432,.938,405,1,388],
	];
	for (const [k, edge] of banks.entries()) {
		const color = ['#266899','#1b5285','#14396c','#092f59'][k];
		const end = Y(edge[k % 2 ? 1 : edge.length - 1]);
		for (let x = floor(edge[0] * w); x < edge.at(-2)! * w; x++) {
			const y = min(end, Y(profile(edge, x / w)) + round(noise(x / 13, k) * 4 - 2));
			const length = end - y;
			const bottom = end + round(min(length * .26, 22 * scale) * (.35 + noise(x / 94, k) * .72));
			const tree = round(min(length * .68, (3 + 3 * k) * scale * rand()));
			box(shore, color, x, y - tree, 1, bottom - y + tree);
			if (tree > 3) box(shore, color, x - 1, y - tree / 2, 3, tree);
			// Layer stands of evergreens along each promontory. The thinner
			// screen of trees on the near bank also picks up the lake light.
			const canopy = ['#3473a4','#216494','#184a75','#0c4261'][k];
			const needles = ['#4589b2','#3174a2','#205b78','#10506a'][k];
			for (let row = y + 3; row < bottom; row += 2 + round(rand() * 3)) {
				const q = noise(x / 31, row / 13 + k) + .65 * noise(x / 7, row / 8) + .28 * rand();
				if (q < .68) continue;
				const length = min(row - y + 1, 1 + round(rand() * (3 + k) * scale));
				box(shore, q > 1.25 ? needles : canopy, x, row - length, 1, length);
			}
			if (rand() < .38) box(shore, color, x - 2, bottom, rand() * 14 + 1);
			box(c, color + 'ab', x, bottom - horizon, 1, round((bottom - y + tree) * .45));
			if (k === 1 && x > w * .56 && x < w * .79 && rand() < .61) {
				windows.push({
					x, y: bottom - round(3 + rand() * min(15 * scale, length)), bottom,
					color: rand() > .5 ? '#ffb962' : '#ffedb2', width: rand() > .66 ? 2 : 1,
					reflection: rand() * 5, phase: lampRand() * 20, period: 8 + lampRand() * 21,
					lit: .68 + lampRand() * .26, shimmer: 1.1 + lampRand() * 2.4,
				});
			}
		}
	}
	const ripples = Array.from({ length: round(w * depth / 139) }, () => ({
		x: rand() * w, y: round(rand() * depth), size: 1 + rand() * 14,
		phase: rand() * 13, rate: .8 + rand() * 2.3, light: rand() > .52,
	}));
	return (ctx: Brush, t: number) => {
		for (let i = 0; i < depth; i++) {
			const wave = sin(i * 1.8 + t * 1.6) + sin(i * .49 - t * 2.1);
			const row = clamp(round(i + (1 + i / depth) * wave), 0, depth - 1);
			ctx.drawImage(c.canvas, 0, row, w, 1, round(wave * 4), horizon + i, w, 1);
		}
		for (const r of ripples) {
			const p = r.phase + t * r.rate, pulse = .5 + .5 * sin(p);
			const x = r.x + 5 * sin(p * .56);
			box(ctx, r.light ? '#d3faff92' : '#2961b87e', x, horizon + r.y, pulse * r.size);
			if (r.light && pulse > .96) box(ctx, '#ffedc5', x, horizon + r.y, r.size * .52);
		}
		ctx.drawImage(shore.canvas, 0, Y(340));
		// Independent household cycles, with a little shimmer while lit.
		for (const light of windows) {
			const age = (t + light.phase) % light.period;
			const remaining = light.period * light.lit - age;
			if (remaining <= 0) continue;
			const pulse = sin(t * light.shimmer + light.phase);
			ctx.globalAlpha = min(1, age * 5, remaining * 5) * (.84 + .16 * pulse);
			box(ctx, light.color, light.x, light.y, light.width);
			ctx.globalAlpha *= .38;
			box(ctx, light.color, light.x, light.bottom + 1, 1, light.reflection * (.7 + .3 * pulse));
		}
		ctx.globalAlpha = 1;
	};
}

function station() {
	const c = layer(118, 84);
	const ink = '#07132e', dark = '#211e37', wood = '#764238', sun = '#ffbc6f';
	// Radio mast, stays, chimney and cedar siding.
	line(c, ink, 86, 6, 63, 38);
	line(c, '#7288a3', 87, 6, 102, 44);
	box(c, ink, 85, 5, 3, 33);
	box(c, '#dfdfde', 86, 7, 1, 28);
	box(c, ink, 55, 22, 5, 22);
	box(c, '#be8f81', 58, 22, 1, 14);
	box(c, ink, 54, 21, 7, 2);
	box(c, ink, 40, 48, 68, 32);
	for (let y = 52; y < 77; y += 3) {
		box(c, dark, 42, y, 31, 2);
		box(c, wood, 75, y, 31, 2);
		box(c, '#b96b49', 102, y, 5);
	}
	for (let y = 0; y <= 22; y++) {
		box(c, ink, 56 - y, 31 + y, 35 + y * 2);
		box(c, y % 4 ? '#152547' : '#405272', 56 - y, 31 + y, 32);
		if (y > 3) box(c, y % 3 ? '#693e3a' : '#432334', 92 - y, 31 + y, 2 * y - 5);
	}
	line(c, '#b4c8dc', 58, 30, 90, 30);
	line(c, '#ffcd94', 90, 31, 112, 53, 2);
	line(c, '#455170', 88, 31, 66, 53, 2);
	box(c, ink, 34, 53, 32, 3);
	box(c, ink, 86, 43, 7, 5);
	box(c, '#bc7645', 87, 44, 5, 2);
	for (const x of [45, 56, 78, 96]) {
		box(c, ink, x - 1, 58, 10, 14);
		box(c, '#ffa13b', x, 59, 8, 11);
		box(c, '#ffe58c', x, 60, 7, 8);
		box(c, wood, x + 3, 59, 1, 11);
		box(c, wood, x, 64, 8);
		box(c, sun, x, 71, 9);
	}
	box(c, dark, 88, 59, 6, 18);
	box(c, sun, 92, 68);
	box(c, '#5a5c74', 40, 77, 69, 2);
	box(c, ink, 38, 79, 73, 3);
	// Offset parabolic dish, turned toward the planet.
	for (const x of [8, 30]) line(c, ink, 18, 58, x, 80, 3);
	box(c, ink, 6, 79, 29, 3);
	box(c, '#687896', 17, 61, 4, 17);
	for (let y = 0; y < 40; y++) for (let x = 0; x < 42; x++) {
		const u = (x - 20) * .82 + (y - 20) * .57;
		const v = (y - 20) * .82 - (x - 20) * .57;
		const rim = (u / 21) ** 2 + (v / 9) ** 2;
		if ((u / 21) ** 2 + (v / 15) ** 2 < 1 && v > 0) box(c, v > 12 ? ink : '#556286', x, y + 31);
		if (rim <= 1) box(c, rim > .83 ? '#fff0ca' : v < -3 ? '#92bad5' : '#c1e1f4', x, y + 31);
	}
	line(c, '#485378', 8, 43, 31, 36);
	line(c, '#485378', 21, 51, 31, 36, 2);
	line(c, '#485378', 34, 59, 31, 36);
	box(c, ink, 30, 34, 4, 4);
	box(c, '#d5f9ff', 31, 34, 3, 2);
	return c.canvas;
}

function pine(h: number, rand: Rand, side: number) {
	const half = Math.ceil(h * .32), c = layer(half * 2 + 1, h + 1);
	const trunk = max(1, round(h / 37));
	box(c, '#07122d', half - floor(trunk / 2), 0, trunk, h);
	for (let y = 2; y < h * .92; y += 1 + rand() * h * .024) {
		for (const sign of [-1, 1]) {
			const len = (1 + y * .29) * (.48 + rand() * .56);
			const slope = rand() * .38;
			for (let j = 0; j < len; j++) {
				const x = half + j * sign, top = y + j * slope - max(0, j - len * .75) * .63;
				box(c, j < len * .59 ? '#05132c' : '#072239', x, top, 1, 1 + (len - j) * (.2 + rand() * .42));
				if (rand() < .8) box(c, sign === side ? '#0e4851' : '#0a2c42', x, top - rand() * 2, 1, 2);
				if (sign === side && rand() < .32) box(c, j > len * .81 ? '#99a841' : '#286259', x, top - 1);
			}
		}
	}
	return c.canvas;
}

function bush(c: Brush, x: number, y: number, radius: number, rand: Rand) {
	const leaves = ['#04132e','#051d35','#083342','#0d494a','#1d6051','#4d803f','#a7af42','#efcd61'];
	for (let i = 0; i < radius * 2.7; i++) {
		const a = rand() * 2 * PI, r = sqrt(rand()) * radius;
		const dx = cos(a) * r, dy = sin(a) * r * .8;
		const size = radius * (.12 + rand() * .23);
		const tone = clamp(floor((dx * .32 - dy) / radius * 3 + rand() * 2), 0, 4);
		for (let j = 0; j < size * 6; j++) {
			const lx = (rand() * 2 - 1) * size, ly = (rand() * 2 - 1) * size;
			if (lx * lx + ly * ly > size * size) continue;
			const color = clamp(tone + floor(rand() * 2.6 - ly / size), 0, 7);
			box(c, leaves[color], x + dx + lx, y + dy + ly, 1 + rand() * 1.5, 1 + rand());
		}
	}
}

export function forest(c: Brush, { w, h, Y, scale }: View) {
	const rand = random(778);
	const height = [0,462,.075,470,.157,476,.196,469,.265,469,.301,466,.317,472,.318,479,.32,484,.321,503,.324,512,.401,525,.47,549,.63,556,.717,540,.78,515,.863,512,.929,489,1,462];
	const ground = (x: number) => Y(profile(height, x / w)) + round((noise(x / 14, 12) - .5) * 6);
	const cliff = ['#081531','#111f41','#1d3151','#304266','#5c6281'];
	for (let x = 0; x < w; x++) {
		const y = ground(x);
		if (y >= h) continue;
		box(c, '#051733', x, y, 1, h - y);
		if (x < w * .35) {
			for (let j = y; j < h; j++) {
				const stratum = noise((x - j * .32) / 10, j / 14) + .38 * noise(x / 2, j / 4);
				box(c, cliff[clamp(floor(stratum * 4.3) - 1, 0, 4)], x, j);
			}
			const turf = (6 + noise(x / 15, 21) * 12) * scale;
			box(c, '#0d4142', x, y, 1, turf);
			box(c, '#276349', x, y - 1, 1, turf * rand() * .67);
			box(c, rand() > .55 ? '#edbf50' : '#98ac41', x, y - rand() * 3, 1, rand() * 4);
		}
	}
	// Broken basalt along the exposed lip of the bluff.
	for (let i = 0; i < 32; i++) {
		const y = Y(477 + i);
		const x = w * .318 + (noise(i / 7, 2) - .25) * scale * 7;
		box(c, cliff[2], w * .315, y, max(1, x - w * .315));
		box(c, rand() < .17 ? '#c59a5b' : cliff[3], x, y);
	}
	const s = min(scale * .88, w / 792);
	const hut = station(), x = round(w * .236 - 59 * s), y = Y(470) - round(81 * s);
	c.imageSmoothingEnabled = false;
	c.drawImage(hut, x, y, round(hut.width * s), round(hut.height * s));
	const trees = [
		[.001,523,167],[.032,502,101],[.063,493,142],[.139,490,80],[.361,559,54],[.404,556,43],
		[.68,565,46],[.739,569,69],[.787,555,76],[.826,546,103],[.881,535,164],[.932,507,95],[.995,517,180],
	].map(([u, base, tall]) => {
		const sprite = pine(round(tall * min(scale, w / 720)), rand, u < .5 ? 1 : -1);
		return { sprite, x: round(w * u) - (sprite.width >> 1), y: Y(base) - sprite.height, phase: rand() * PI * 2 };
	});
	const shrubs = layer(w, h - Y(399));
	shrubs.translate(0, -Y(399));
	for (let row = 0; row < 6; row++) {
		for (let x = 0; x < w; x += (7 + rand() * 12) * scale) {
			const u = x / w;
			const rise = u < .19 ? 9 - 38 * (1 - u / .19) : u < .34 ? 55 : u > .85 ? -14 : 11;
			const y = ground(x) + round((rise + row * 14 + rand() * 11) * scale);
			if (y < h + 23 * scale) bush(shrubs, x, y, (11 + rand() * 14) * scale, rand);
		}
	}
	return { trees, shrubs: shrubs.canvas, beacon: [x + round(86 * s), y + round(5 * s)] };
}

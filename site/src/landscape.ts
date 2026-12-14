import { glow, layer, random, sky, traffic } from './sky';
import { box, forest, lake, mountains } from './alpine';

const { sin, round, min, max } = Math;
type Camera = { x: number; y: number };
type Brush = CanvasRenderingContext2D;

function wind(ctx: Brush, trees: ReturnType<typeof forest>['trees'], time: number) {
	for (const { sprite, x, y, phase } of trees) {
		const gust = .67 * sin(time * 1.57 - x * .024) + .33 * sin(time * 2.63 + phase);
		const sway = sprite.height * .031 * gust;
		// Bunch equal offsets into a single blit. Only the crowns lean.
		let start = 0, offset = round(sway);
		for (let j = 1; j <= sprite.height; j++) {
			const next = round(sway * (1 - j / sprite.height) ** 2);
			if (next === offset && j < sprite.height) continue;
			ctx.drawImage(sprite, 0, start, sprite.width, j - start, x + offset, y + start, sprite.width, j - start);
			start = j;
			offset = next;
		}
	}
}

function compose(scene: HTMLElement, width: number, height: number) {
	const mobile = width <= 900 && !(width > height && height <= 540);
	// One isotropic pixel grid. Never squeeze a panorama to the viewport:
	// choose the field of view, then draw every ridge and tree at that scale.
	const unit = mobile ? 1.15 : max(1, height / 540, width / 1500);
	const viewW = round(width / unit), viewH = round(height / unit);
	const scale = mobile ? min(viewH / 875, viewW / 496) : viewH / 540;
	const padX = Math.ceil(9 * scale), padY = Math.ceil(5 * scale);
	const w = viewW + 2 * padX, h = viewH + 2 * padY;
	const Y = (y: number) => h - padY + round((y - 540) * scale);
	const view = { w, h, scale, Y };
	const ratio = min(devicePixelRatio, 4 / unit);
	const planes: { el: HTMLCanvasElement; depth: number }[] = [];
	const animations: ((time: number) => void)[] = [];

	// Expand logical pixels once with nearest-neighbor sampling, then let the
	// compositor slide each canvas by fractional CSS pixels at display speed.
	function plane(depth: number, top: number, bottom: number, paint: (ctx: Brush) => void | ((t: number) => void)) {
		const src = layer(w, bottom - top);
		src.translate(0, -top);
		src.imageSmoothingEnabled = false;
		const update = paint(src);
		const dst = layer(w * unit * ratio, (bottom - top) * unit * ratio);
		const el = dst.canvas;
		el.style.width = `${100 * w / viewW}%`;
		el.style.height = `${100 * (bottom - top) / viewH}%`;
		el.style.left = `${-100 * padX / viewW}%`;
		el.style.top = `${100 * (top - padY) / viewH}%`;
		dst.imageSmoothingEnabled = false;
		dst.globalCompositeOperation = 'copy';
		const present = () => dst.drawImage(src.canvas, 0, 0, el.width, el.height);
		if (update) animations.push(t => {
			src.clearRect(0, top, w, bottom - top);
			update(t);
			present();
		});
		else present();
		planes.push({ el, depth });
	}
	// Lower the distant horizon behind the centered desktop composition.
	// Translate each depth independently so the near trees and cabin retain
	// their height, rather than scaling the landscape to fit the space.
	const ridgeY = (y: number) => Y(y + (mobile ? 0 : 32));
	const shoreY = (y: number) => Y(y + (mobile ? 0 : 13));
	const nightEnd = max(1, ridgeY(mobile ? 280 : 308));
	plane(.08, 0, ridgeY(451), ctx => {
		const field = layer(w, ridgeY(451));
		const lights = sky(field, w, h, nightEnd, ridgeY(398), mobile);
		return t => { ctx.drawImage(field.canvas, 0, 0); lights(ctx, t); };
	});
	const formation = mobile ? max(Y(339), h * (width < 350 ? .85 : .798)) : Y(117);
	for (const reverse of [true, false]) {
		const lane = round(reverse ? h * .128 : formation);
		plane(reverse ? .17 : .58, lane - 14, lane + 34, ctx => {
			const draw = traffic(w, lane, min(1.2, max(.7, scale)), reverse);
			return t => draw(ctx, t);
		});
	}
	plane(.26, ridgeY(275), ridgeY(453), ctx => mountains(ctx, { ...view, Y: ridgeY }));
	plane(.46, shoreY(340), h, ctx => {
		const draw = lake({ ...view, Y: shoreY });
		return t => draw(ctx, t);
	});
	const bluff = layer(w, h - Y(330));
	bluff.translate(0, -Y(330));
	// Leave the radio beacon visible below the two command rows.
	const drop = mobile ? 0 : min(32, max(0, round((1120 - height) / 12)));
	const foregroundY = (y: number) => Y(y + drop);
	const { trees, beacon, shrubs } = forest(bluff, { ...view, Y: foregroundY });
	plane(.79, Y(330), h, ctx => {
		ctx.drawImage(bluff.canvas, 0, Y(330));
	});
	plane(.79, Y(375), Y(475), ctx => t => {
		const [x, y] = beacon;
		const pulse = (.5 + .5 * sin(t * 3.2)) ** 3;
		glow(ctx, x, y, 9 * scale, `#ff2929${pulse > .5 ? 'c0' : '40'}`);
		box(ctx, '#ff423a', x - 1, y - 1, 3, 3);
		if (pulse > .5) box(ctx, '#fff3c2', x, y);
	});
	const rand = random(236);
	const fireflies = Array.from({ length: 64 }, () => ({
		x: w * (rand() < .5 ? rand() * .38 : .82 + rand() * .18),
		y: Y(463 + rand() * 80), phase: rand() * 24,
	}));
	plane(1, Y(311), h, ctx => t => {
		wind(ctx, trees, t);
		ctx.drawImage(shrubs, 0, foregroundY(399));
		for (const f of fireflies) {
			const p = t + f.phase;
			ctx.globalAlpha = (.5 + .5 * sin(1.37 * p)) ** 4;
			if (ctx.globalAlpha < .1) continue;
			const x = round(f.x + 5 * sin(p * .83)), y = round(f.y + 7 * sin(p * .57));
			glow(ctx, x, y, 4, '#e4ff748c');
			box(ctx, '#ffffa9', x, y);
		}
		ctx.globalAlpha = 1;
	});
	scene.replaceChildren(...planes.map(p => p.el));
	let painted = -1;
	return (t: number, camera: Camera) => {
		for (const { el, depth } of planes) {
			const x = camera.x * (padX - 1) * depth * unit;
			const y = camera.y * (padY - 1) * depth * unit;
			el.style.transform = `translate3d(${x}px,${y}px,0)`;
		}
		const step = Math.floor(t * 30);
		if (painted === step) return;
		painted = step;
		for (const animate of animations) animate(t);
	};
}

export function landscape(scene: HTMLElement) {
	let draw: ReturnType<typeof compose> | undefined;
	let time = 0, timer = 0;
	const camera = { x: 0, y: 0 }, target = { x: 0, y: 0 };
	const center = () => { target.x = target.y = 0; };
	const clamp = (v: number) => max(-1, min(1, v));
	let enabled = false;
	window.addEventListener('pointermove', event => {
		if (!enabled || event.pointerType !== 'mouse') return;
		target.x = clamp(1 - 2 * event.clientX / innerWidth);
		target.y = clamp(1 - 2 * event.clientY / innerHeight);
	}, { passive: true });
	document.documentElement.addEventListener('pointerleave', center);
	window.addEventListener('blur', center);
	if (document.createElement('canvas').getContext('2d')) {
		// Pinch zoom magnifies the composited page without resizing the layout.
		// Preserve hard edges there, but retain subpixel motion at normal scale.
		const zoom = () => scene.classList.toggle('magnified', (visualViewport?.scale ?? 1) > 1 || devicePixelRatio > 3);
		zoom();
		visualViewport?.addEventListener('resize', zoom);
		new ResizeObserver(([{ contentRect: { width, height } }]) => {
			clearTimeout(timer);
			if (!width || !height) return;
			const rebuild = () => {
				draw = compose(scene, width, height);
				draw(time, camera);
			};
			if (draw) timer = window.setTimeout(rebuild, 100);
			else rebuild();
		}).observe(scene);
	}
	return {
		follow(active: boolean, reset: boolean) {
			enabled = active;
			if (!enabled) center();
			if (reset) { camera.x = camera.y = 0; draw?.(time, camera); }
		},
		tick(dt: number) {
			const ease = 1 - Math.exp(-dt / .16);
			camera.x += (target.x - camera.x) * ease;
			camera.y += (target.y - camera.y) * ease;
			time += dt;
			draw?.(time, camera);
		},
	};
}

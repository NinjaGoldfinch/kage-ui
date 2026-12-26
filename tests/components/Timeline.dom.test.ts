import { createRawSnippet, flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Timeline from '../../src/lib/components/Timeline.svelte';
import { ASSUMED_TRACK_WIDTH_PX } from '../../src/lib/timeline/clusters.js';
import { formatTime } from '../../src/lib/timeline/format.js';
import { rulerLabels, type MetricKey } from '../../src/lib/timeline/graph.js';
import type { AdvantageSample, OwnSample, Side, TimelineMarker } from '../../src/lib/timeline/types.js';
import { viewingWindow } from '../../src/lib/timeline/window.js';
import { resizeTo } from '../support/resize.js';
import LayeredTimeline from '../support/LayeredTimeline.svelte';
import TippedTimeline from '../support/TippedTimeline.svelte';
import { reactive } from '../support/reactive.svelte.js';

/**
 * The timeline's five states and its playhead, ported from the recorder's
 * `Timeline.test.ts`.
 *
 * jsdom reports every element as zero wide, and until the track is measured
 * the timeline lays markers out at `ASSUMED_TRACK_WIDTH_PX`. Tests that need a
 * width say so with `resizeTo`.
 */

const marker = (over: Partial<TimelineMarker> = {}): TimelineMarker => ({
	kind: 'kill',
	videoTimeS: 0,
	...over
});

const sample = (over: Partial<AdvantageSample> = {}): AdvantageSample => ({
	videoTimeS: 0,
	gold: null,
	kills: null,
	cs: null,
	...over
});

type Props = ComponentProps<typeof Timeline>;

let host: HTMLElement | null = null;
let instance: Record<string, unknown> | null = null;

const ALL_CALLBACKS = {
	onmetric: () => {},
	onseek: () => {},
	onscrub: () => {},
	onscrubstart: () => {}
};

function render(over: Partial<Props> = {}) {
	host = document.createElement('div');
	document.body.append(host);
	instance = mount(Timeline, {
		target: host,
		props: {
			markers: [],
			samples: [],
			side: 'blue' as Side | null,
			metric: 'gold' as MetricKey,
			window: viewingWindow(0, 600, 600),
			currentTimeS: 0,
			...ALL_CALLBACKS,
			...over
		}
	});
	return host;
}

const picker = (el: HTMLElement) => el.querySelector<HTMLElement>('.timeline-metric');
const items = (el: HTMLElement) => [
	...(picker(el)?.querySelectorAll<HTMLButtonElement>('button') ?? [])
];
const track = (el: HTMLElement) => el.querySelector<HTMLElement>('.timeline-body')!;

afterEach(async () => {
	if (instance) await unmount(instance, { outro: false });
	host?.remove();
	instance = null;
	host = null;
});

describe("the graph's states", () => {
	it('hides the picker entirely when there is no data at all', () => {
		const el = render({ samples: [] });
		expect(el.textContent).toContain('No metric data for this recording');
		expect(picker(el)?.hidden).toBe(true);
		expect(el.querySelector('.timeline-graph')).toBeNull();
	});

	it('disables the picker when the sign of every diff is unknowable', () => {
		// **The state that matters most.** Drawing the curve anyway would risk
		// telling someone they were ahead in a game they lost. The picker is
		// disabled rather than hidden: the data exists, it just cannot be read.
		const el = render({ side: null, samples: [sample({ gold: 500 })] });
		expect(el.textContent).toContain('Team side unknown');
		expect(picker(el)?.hidden).toBe(false);
		expect(items(el)).toHaveLength(4);
		expect(items(el).every((b) => b.disabled)).toBe(true);
	});

	it('leaves the picker usable when the user turned the graph off', () => {
		// A choice, not an absence.
		const el = render({
			metric: 'none',
			samples: [sample({ gold: 1, videoTimeS: 1 }), sample({ gold: 2, videoTimeS: 2 })]
		});
		expect(el.querySelector('.timeline-graph')).toBeNull();
		expect(items(el).some((b) => b.disabled)).toBe(false);
		expect(items(el).find((b) => b.getAttribute('aria-checked') === 'true')?.textContent).toBe(
			'Off'
		);
	});

	it('gives gold its own message', () => {
		const samples = [sample({ videoTimeS: 1 }), sample({ videoTimeS: 2 })];
		expect(render({ samples, metric: 'gold' }).textContent).toContain(
			'No gold data for this recording'
		);
	});

	it("draws the curve, the baseline and both filled halves", () => {
		const el = render({
			samples: [sample({ gold: -1000, videoTimeS: 0 }), sample({ gold: 2000, videoTimeS: 600 })]
		});
		const svg = el.querySelector('.timeline-graph');
		expect(svg).not.toBeNull();
		expect(svg?.querySelectorAll('.tl-area')).toHaveLength(2);
		expect(svg?.querySelector('.tl-baseline')).not.toBeNull();
		expect(svg?.querySelector('.tl-line')?.getAttribute('d')).toContain('M');
		expect(el.textContent).toContain('+2.0k at end');
	});

	it('reports a metric change rather than applying it itself', () => {
		// The app owns the choice, so a second view of the same recording cannot
		// disagree with this one.
		const onmetric = vi.fn();
		const el = render({
			samples: [sample({ gold: 1, videoTimeS: 1 }), sample({ gold: 2, videoTimeS: 2 })],
			onmetric
		});
		items(el)
			.find((b) => b.textContent === 'CS')
			?.click();
		expect(onmetric).toHaveBeenCalledWith('cs');
	});

	const twoSamples = () => [
		sample({ gold: -1000, videoTimeS: 0 }),
		sample({ gold: 2000, videoTimeS: 600 })
	];
	const colourOf = (el: HTMLElement, name: '--tl-ours' | '--tl-theirs') =>
		el.querySelector<HTMLElement>('.vod-timeline')?.style.getPropertyValue(name);

	it("fills our half with team-blue and the enemy's with team-red when we are ORDER", () => {
		const el = render({ side: 'blue', samples: twoSamples() });
		expect(colourOf(el, '--tl-ours')).toBe('var(--color-team-blue)');
		expect(colourOf(el, '--tl-theirs')).toBe('var(--color-team-red)');
		expect(el.querySelector('.tl-area-ahead')?.getAttribute('fill')).toMatch(/^url\(#.+-fill-ahead\)$/);
	});

	it('fills them the same when we are CHAOS', () => {
		const el = render({ side: 'red', samples: twoSamples() });
		expect(colourOf(el, '--tl-ours')).toBe('var(--color-team-blue)');
		expect(colourOf(el, '--tl-theirs')).toBe('var(--color-team-red)');
	});

	it('colours each figure by its own sign, and text-2 at zero', () => {
		const colours = (golds: [number, number]) => {
			const el = render({
				samples: [
					sample({ gold: golds[0], videoTimeS: 0 }),
					sample({ gold: golds[1], videoTimeS: 600 })
				],
				currentTimeS: 300
			});
			return ['.timeline-figure-now', '.timeline-figure-end'].map((c) =>
				el.querySelector(c)?.getAttribute('style')
			);
		};
		const [now, end] = colours([-1000, 2000]);
		expect(now).toContain('var(--color-team-red)');
		expect(end).toContain('var(--color-team-blue)');
		for (const style of colours([0, 0])) expect(style).toContain('var(--color-text-2)');
	});

	it("leaves the player's own figures uncoloured", () => {
		const own: OwnSample[] = [0, 600].map((videoTimeS) => ({
			videoTimeS,
			gold: 500,
			cs: null,
			level: null
		}));
		const el = render({ own, metric: 'my-gold' });
		expect(el.querySelector('.timeline-figure-end')?.getAttribute('style') ?? '').not.toContain(
			'color'
		);
	});

	it('draws no graph when the side is unknown', () => {
		const el = render({ side: null, samples: twoSamples() });
		expect(el.querySelector('.timeline-graph')).toBeNull();
	});

	it('shows the figure at the playhead and at the end', () => {
		const el = render({ side: 'blue', samples: twoSamples(), currentTimeS: 300 });
		const figures = el.querySelector('.timeline-figures')?.textContent ?? '';
		expect(figures).toContain('Gold diff');
		expect(figures).toContain('-1.0k at 5:00');
		expect(figures).toContain('+2.0k at end');
	});
});

describe('the ruler', () => {
	it('keeps the first label off the edge and the graph and markers clear of the strip', () => {
		const el = render({
			samples: [
				{ videoTimeS: 0, gold: 0, kills: 0, cs: 0 },
				{ videoTimeS: 600, gold: 2000, kills: 3, cs: 10 }
			]
		});
		expect(el.querySelector('.ruler-label')!.classList).toContain('pl-2');
		expect(el.querySelector('.timeline-ruler')!.classList).toContain('h-7');
		expect(el.querySelector('.timeline-glyphs')!.classList).toContain('h-6');
		expect(el.querySelector('.timeline-graph')!.classList).toContain('top-6');
		expect(el.querySelector('.timeline-graph')!.classList).toContain('h-[calc(100%-3.25rem)]');
	});

	it('labels from zero, which is where the window starts', () => {
		// The ruler reads 0:00 where the player starts, so the skipped loading
		// screen is not a stretch of timeline with nothing in it.
		const labels = render().querySelectorAll('.ruler-label');
		expect(labels.length).toBeGreaterThan(1);
		expect(labels[0]!.textContent?.trim()).toBe('0:00');
	});

	it('respaces its labels and minor ticks once the track is measured', () => {
		const live = { start: 0, end: 2067, span: 2067 };
		const el = render({ window: live });
		const read = () =>
			[...el.querySelectorAll<HTMLElement>('.ruler-label')].map((l) => ({
				text: l.textContent?.trim(),
				cls: l.getAttribute('class') ?? ''
			}));
		const gap = () => el.querySelector('.timeline-ruler')!.getAttribute('style')!;
		const text = (w: number) => rulerLabels(live.span, w).map((l) => formatTime(l.t));
		expect(read().map((l) => l.text)).toEqual(text(ASSUMED_TRACK_WIDTH_PX));
		expect(gap()).toContain(`transparent ${((300 / 4 / 2067) * 100).toFixed(4)}%`);

		resizeTo(track(el), 278);
		flushSync();
		const labels = read();
		expect(labels.map((l) => l.text)).toEqual(text(278));
		expect(labels.map((l) => l.text)).toEqual(['0:00', '15:00', '30:00']);
		const has = (cls: string, c: string) => cls.split(' ').includes(c);
		expect(labels.map((l) => has(l.cls, 'translate-x-0'))).toEqual([true, false, false]);
		expect(labels.map((l) => has(l.cls, '-translate-x-1/2'))).toEqual([false, true, false]);
		expect(labels.map((l) => has(l.cls, '-translate-x-full'))).toEqual([false, false, true]);
		for (const l of labels) {
			expect(l.cls).not.toContain('first:');
			expect(l.cls).not.toContain('last:');
		}
		expect(gap()).toContain(`transparent ${((900 / 4 / 2067) * 100).toFixed(4)}%`);
	});

	it('renders nothing to measure against for an empty window', () => {
		const el = render({ window: viewingWindow(0, null, 0) });
		expect(el.querySelectorAll('.ruler-label')).toHaveLength(0);
	});
});

describe('the playhead', () => {
	it('sits at the fraction of the window the video is at', () => {
		const el = render({ window: viewingWindow(0, 100, 100), currentTimeS: 50 });
		// Parsed rather than compared as a string: jsdom normalises "50.000%".
		const left = el.querySelector<HTMLElement>('.timeline-playhead')?.style.left ?? '';
		expect(Number.parseFloat(left)).toBeCloseTo(50);
	});

	it('is pinned at zero before anything has loaded', () => {
		const el = render({ window: viewingWindow(0, null, 0), currentTimeS: 0 });
		const left = el.querySelector<HTMLElement>('.timeline-playhead')?.style.left ?? '';
		expect(Number.parseFloat(left)).toBe(0);
	});
});

describe('markers', () => {
	// Replaces the recorder's "draws no glyphs when the body has no measured
	// width": markers are laid out at an assumed width until the track is measured.
	it('lays markers out at the assumed width until the track is measured', () => {
		expect(ASSUMED_TRACK_WIDTH_PX).toBe(640);
		// 30 s of a 600 s window is 32 px at 640 px: two glyphs.
		const el = render({
			markers: [marker({ videoTimeS: 60 }), marker({ videoTimeS: 90 })]
		});
		expect(el.querySelectorAll('.marker-glyph')).toHaveLength(2);
		expect(el.querySelector('.glyph-badge')).toBeNull();

		// 15 px at 300 px: one glyph holding both.
		resizeTo(track(el), 300);
		flushSync();
		expect(el.querySelectorAll('.marker-glyph')).toHaveLength(1);
		expect(el.querySelector('.glyph-badge')?.textContent).toBe('2');
	});
});

describe('the marker lane', () => {
	// 126 s and 128 s start more than `CLUSTER_PX` apart at 640 px, but the
	// cluster's glyph would overlap the single one.
	it('makes one glyph of a cluster and a marker too close to it', () => {
		const seeks: number[] = [];
		const el = render({
			markers: [100, 126, 128].map((videoTimeS) => marker({ videoTimeS })),
			onseek: (t: number) => seeks.push(t)
		});
		expect(el.querySelectorAll('.marker-glyph')).toHaveLength(1);
		expect(el.querySelector('.glyph-badge')?.textContent).toBe('3');
		el.querySelector<HTMLButtonElement>('.marker-glyph')!.click();
		expect(seeks).toEqual([100]);
	});

	it('leaves the layer over the whole track, outside the lane', () => {
		const layer = createRawSnippet(() => ({ render: () => `<i class="layered"></i>` }));
		const el = render({ layer });
		expect(el.querySelector('.layered')!.parentElement).toBe(track(el));
	});

	it('keeps the tooltip clear of the glyph under it', () => {
		const tooltip = render().querySelector('.timeline-tooltip')!;
		expect(tooltip.classList).toContain('bottom-[calc(100%-0.125rem)]');
	});
});

describe('the cluster tooltip', () => {
	/**
	 * jsdom lays nothing out, so every measurement the placement reads is zero
	 * unless it is stubbed. These stub only what the code actually reads, which
	 * is the width of the body, the tooltip's own width, and whether its content
	 * overflows.
	 */
	function widen(el: HTMLElement, width = 400) {
		resizeTo(track(el), width);
		flushSync();
	}

	function hover(el: HTMLElement) {
		const glyph = el.querySelector<HTMLElement>('.marker-glyph');
		if (!glyph) throw new Error('no marker glyph');
		glyph.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
		return glyph;
	}

	/**
	 * Hovers, measures, hovers again.
	 *
	 * The tooltip does not exist until something is hovered, so its dimensions
	 * cannot be stubbed before the first hover, and placement reads them. The
	 * second hover is what places it with the measurements in hand.
	 */
	async function openTooltip(el: HTMLElement, { width = 100, overflows = false } = {}) {
		hover(el);
		await Promise.resolve();
		const tooltip = el.querySelector<HTMLElement>('.timeline-tooltip');
		if (tooltip) {
			Object.defineProperty(tooltip, 'offsetWidth', { value: width, configurable: true });
			Object.defineProperty(tooltip, 'scrollHeight', {
				value: overflows ? 500 : 50,
				configurable: true
			});
			Object.defineProperty(tooltip, 'clientHeight', { value: 50, configurable: true });
		}
		hover(el);
		await Promise.resolve();
		return el.querySelector<HTMLElement>('.timeline-tooltip');
	}

	it('shows the markers in the cluster it was opened on', async () => {
		const el = render({ markers: [marker({ videoTimeS: 60, kind: 'kill' })] });
		widen(el);
		const tooltip = await openTooltip(el);
		expect(tooltip?.textContent).toContain('1:00');
	});

	it('stays inside the timeline at either end', async () => {
		const el = render({ markers: [marker({ videoTimeS: 0 })] });
		widen(el, 400);
		const tooltip = await openTooltip(el, { width: 100 });
		const left = Number.parseFloat(tooltip?.style.left ?? '0');
		// Half its own width in from the edge, never off it.
		expect(left).toBeGreaterThanOrEqual(50);
		expect(left).toBeLessThanOrEqual(350);
	});

	it.each([
		['start', 0],
		['end', 600]
	])('spans the track from edge to edge at the %s when as wide as the track', async (_, videoTimeS) => {
		const el = render({ markers: [marker({ videoTimeS })] });
		widen(el, 294);
		const tooltip = await openTooltip(el, { width: 294 });
		expect(Number.parseFloat(tooltip?.style.left ?? '0')).toBe(147);
	});

	it('stays centred on a glyph in the middle of the track', async () => {
		const el = render({ markers: [marker({ videoTimeS: 300 })] });
		widen(el, 400);
		const tooltip = await openTooltip(el, { width: 100 });
		expect(Number.parseFloat(tooltip?.style.left ?? '0')).toBe(200);
	});

	it('takes the pointer only when it actually overflows', async () => {
		// It reaches the top of the track, so making it hoverable unconditionally
		// would put a dead strip over the glyphs underneath.
		const el = render({ markers: [marker({ videoTimeS: 60 })] });
		widen(el);
		expect((await openTooltip(el, { overflows: false }))?.dataset.scrollable).toBe('false');

		const scrollable = render({ markers: [marker({ videoTimeS: 60 })] });
		widen(scrollable);
		expect((await openTooltip(scrollable, { overflows: true }))?.dataset.scrollable).toBe('true');
	});

	it('survives a hover before the tooltip has been laid out', async () => {
		const el = render({ markers: [marker({ videoTimeS: 60 })] });
		// A width, so the glyph is laid out, but nothing stubbed on the tooltip:
		// every measurement it makes is zero, which is what a hover on the first
		// frame really sees.
		widen(el);
		hover(el);
		await Promise.resolve();
		expect(el.querySelector('.vod-timeline')).not.toBeNull();
	});

	it("seeks to the first marker in the cluster when the glyph is pressed", () => {
		const seeks: number[] = [];
		const el = render({
			markers: [marker({ videoTimeS: 90 })],
			onseek: (t: number) => seeks.push(t)
		});
		widen(el);
		el.querySelector<HTMLButtonElement>('.marker-glyph')?.click();
		expect(seeks).toEqual([90]);
	});

	it('seeks to the first marker, not the glyph\'s centre, when a cluster is pressed', () => {
		const seeks: number[] = [];
		const el = render({
			markers: [marker({ videoTimeS: 90 }), marker({ kind: 'death', videoTimeS: 94 })],
			onseek: (t: number) => seeks.push(t)
		});
		widen(el);
		expect(el.querySelectorAll('.marker-glyph')).toHaveLength(1);
		el.querySelector<HTMLButtonElement>('.marker-glyph')?.click();
		expect(seeks).toEqual([90]);
	});

	it('leaves Space to the player once it has been clicked', () => {
		// A clicked glyph keeps focus, and a focused button takes Space for
		// itself: without the mark, Space pressed it again and snapped the
		// playhead back instead of playing (`ownsSpace`).
		const el = render({ markers: [marker({ videoTimeS: 90 })] });
		widen(el);
		const glyph = el.querySelector<HTMLButtonElement>('.marker-glyph');
		expect(glyph?.dataset.spacePlays).toBe('true');
	});

	it('names every marker in the cluster for a screen reader', () => {
		const el = render({ markers: [marker({ videoTimeS: 90, kind: 'kill' })] });
		widen(el);
		const label = el.querySelector('.marker-glyph')?.getAttribute('aria-label');
		expect(label).toContain('1:30');
	});

	it('names every marker of a merged cluster, in time order', () => {
		const el = render({
			markers: [marker({ videoTimeS: 60 }), marker({ videoTimeS: 61, kind: 'death' })]
		});
		widen(el, 400);
		const label = el.querySelector('.marker-glyph')?.getAttribute('aria-label') ?? '';
		expect(label.split('; ')).toHaveLength(2);
		expect(label.indexOf('1:00')).toBeLessThan(label.indexOf('1:01'));
	});

	it("colours each row by its own marker, and the glyph by the lead's", async () => {
		// The turret comes first in time; the dragon leads.
		const el = render({
			markers: [
				marker({ kind: 'turret', videoTimeS: 60, ours: true }),
				marker({ kind: 'dragon', videoTimeS: 61, ours: false })
			]
		});
		widen(el);
		const glyphs = el.querySelectorAll<HTMLElement>('.marker-glyph');
		expect(glyphs).toHaveLength(1);
		expect(glyphs[0]!.style.getPropertyValue('--marker-tint')).toBe('var(--color-text-2)');
		expect(glyphs[0]!.querySelector('svg')?.classList.contains('lucide-flame')).toBe(true);

		const tooltip = await openTooltip(el);
		const icons = [...tooltip!.querySelectorAll('.tooltip-row > span:first-child')].map((s) =>
			s.getAttribute('style')
		);
		expect(icons).toHaveLength(2);
		expect(icons[0]).toContain('var(--color-team-blue)');
		expect(icons[1]).toContain('var(--color-team-red)');
	});

	it('groups repeated events into one tooltip row with a muted count and ranges, and still seeks to the first marker', async () => {
		const seeks: number[] = [];
		const timed = (kind: string, videoTimeS: number, gameTimeS: number, ours: boolean) =>
			({ kind, videoTimeS, gameTimeS, ours }) as TimelineMarker & { gameTimeS: number };
		const el = render({
			markers: [
				timed('voidgrubs', 505, 480, false),
				timed('dragon', 510, 485, true),
				timed('voidgrubs', 514, 489, false),
				timed('voidgrubs', 523, 498, false)
			],
			onseek: (t: number) => seeks.push(t)
		});
		widen(el);

		const glyph = el.querySelector<HTMLButtonElement>('.marker-glyph')!;
		expect(glyph.querySelector('.glyph-badge')?.textContent).toBe('4');
		expect(glyph.style.getPropertyValue('--marker-tint')).toBe('var(--color-team-red)');

		const tooltip = await openTooltip(el);
		const rows = [...tooltip!.querySelectorAll('.tooltip-row')];
		expect(rows).toHaveLength(2);

		expect(rows[0]!.textContent).toContain('Lost Voidgrubs');
		const countEl = rows[0]!.querySelector('.row-count')!;
		expect(countEl.textContent).toBe('×3');
		expect(countEl.classList.contains('text-muted')).toBe(true);
		expect(countEl.classList.contains('tabular-nums')).toBe(true);
		expect(rows[0]!.querySelector('.marker-game-time')?.textContent).toBe('8:00–8:18');
		expect(rows[0]!.querySelectorAll('.marker-times > span')).toHaveLength(1);
		expect(rows[0]!.querySelector('.marker-times')?.textContent?.trim()).toBe('8:00–8:18');

		expect(rows[1]!.textContent).toContain('Dragon');
		expect(rows[1]!.querySelector('.row-count')).toBeNull();
		expect(rows[1]!.querySelector('.marker-game-time')?.textContent).toBe('8:05');
		expect(rows[1]!.querySelectorAll('.marker-times > span')).toHaveLength(1);
		expect(rows[1]!.querySelector('.marker-times')?.textContent?.trim()).toBe('8:05');

		glyph.click();
		expect(seeks).toEqual([505]);
	});

	it('falls back to video time or range in tooltip rows when no event has a finite gameTimeS', async () => {
		const el = render({
			markers: [
				{ kind: 'voidgrubs', videoTimeS: 505, ours: false },
				{ kind: 'voidgrubs', videoTimeS: 514, ours: false },
				{ kind: 'kill', videoTimeS: 510 },
				{
					kind: 'dragon',
					videoTimeS: 512,
					gameTimeS: 487,
					ours: true
				} as TimelineMarker & { gameTimeS: number },
				{ kind: 'dragon', videoTimeS: 520, ours: true }
			]
		});
		widen(el);

		const tooltip = await openTooltip(el);
		const rows = [...tooltip!.querySelectorAll('.tooltip-row')];
		expect(rows).toHaveLength(3);
		// Grouped row with no gameTimeS: video range only.
		expect(rows[0]!.querySelector('.marker-game-time')).toBeNull();
		expect(rows[0]!.querySelectorAll('.marker-times > span')).toHaveLength(1);
		expect(rows[0]!.querySelector('.marker-times')?.textContent?.trim()).toBe('8:25–8:34');
		// Single row with no gameTimeS: video time only.
		expect(rows[1]!.querySelector('.marker-game-time')).toBeNull();
		expect(rows[1]!.querySelectorAll('.marker-times > span')).toHaveLength(1);
		expect(rows[1]!.querySelector('.marker-times')?.textContent?.trim()).toBe('8:30');
		// Partly timed row: game clock of the timed event only.
		expect(rows[2]!.querySelector('.marker-game-time')?.textContent).toBe('8:07');
		expect(rows[2]!.querySelectorAll('.marker-times > span')).toHaveLength(1);
		expect(rows[2]!.querySelector('.marker-times')?.textContent?.trim()).toBe('8:07');
	});

	it('colours unknown-owner tooltip rows by takenBy while keeping the glyph neutral', async () => {
		for (const side of ['blue', 'red', null] as const) {
			const el = render({
				side,
				markers: [
					marker({ kind: 'dragon', videoTimeS: 60, ours: 'unknown', takenBy: 'blue' }),
					marker({ kind: 'baron', videoTimeS: 61, ours: 'unknown', takenBy: 'red' }),
					marker({ kind: 'herald', videoTimeS: 62, ours: 'unknown' })
				]
			});
			widen(el);

			const glyph = el.querySelector<HTMLElement>('.marker-glyph')!;
			expect(glyph.style.getPropertyValue('--marker-tint'), String(side)).toBe(
				'var(--color-text-2)'
			);

			const tooltip = await openTooltip(el);
			const icons = [...tooltip!.querySelectorAll('.tooltip-row > span:first-child')].map((s) =>
				s.getAttribute('style')
			);
			expect(icons).toHaveLength(3);
			expect(icons[0], String(side)).toContain('var(--color-team-blue)');
			expect(icons[1], String(side)).toContain('var(--color-team-red)');
			expect(icons[2], String(side)).toContain('var(--color-text-2)');

			await unmount(instance!, { outro: false });
			instance = null;
			el.remove();
			host = null;
		}
	});

	it('keeps a grouped row neutral when its events disagree on takenBy', async () => {
		const el = render({
			markers: [
				marker({ kind: 'takedown', videoTimeS: 60, label: 'Skirmish', ours: 'unknown', takenBy: 'blue' }),
				marker({ kind: 'takedown', videoTimeS: 61, label: 'Skirmish', ours: 'unknown', takenBy: 'red' }),
				marker({ kind: 'takedown', videoTimeS: 65, label: 'Missing side', ours: 'unknown', takenBy: 'blue' }),
				marker({ kind: 'takedown', videoTimeS: 66, label: 'Missing side', ours: 'unknown' })
			]
		});
		widen(el);

		const tooltip = await openTooltip(el);
		const rows = [...tooltip!.querySelectorAll('.tooltip-row')];
		expect(rows).toHaveLength(2);
		expect(rows[0]!.querySelector('.row-count')?.textContent).toBe('×2');
		expect(rows[0]!.querySelector('span:first-child')?.getAttribute('style')).toContain(
			'var(--color-text-2)'
		);
		expect(rows[1]!.querySelector('.row-count')?.textContent).toBe('×2');
		expect(rows[1]!.querySelector('span:first-child')?.getAttribute('style')).toContain(
			'var(--color-text-2)'
		);
	});

	it('shows the gold swing line after the last row for a single marker', async () => {
		const el = render({
			samples: [sample({ videoTimeS: 100, gold: 500 }), sample({ videoTimeS: 150, gold: 1700 })],
			markers: [marker({ kind: 'kill', videoTimeS: 120 })]
		});
		widen(el);

		const tooltip = await openTooltip(el);
		const goldLines = tooltip!.querySelectorAll('.tooltip-gold');
		expect(goldLines).toHaveLength(1);
		const goldLine = goldLines[0]!;
		const rows = tooltip!.querySelectorAll('.tooltip-row');
		expect(rows).toHaveLength(1);
		expect(
			rows[0]!.compareDocumentPosition(goldLine) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(goldLine.classList.contains('border-t')).toBe(true);
		expect(goldLine.classList.contains('border-border')).toBe(true);

		const spans = goldLine.querySelectorAll('span');
		expect(spans).toHaveLength(2);
		expect(spans[0]!.textContent).toBe('Gold swing');
		expect(spans[0]!.classList.contains('text-muted')).toBe(true);
		expect(spans[1]!.textContent).toBe('+1.2k');
		expect(spans[1]!.classList.contains('tabular-nums')).toBe(true);
		expect(spans[1]!.getAttribute('style')).toContain('var(--color-team-blue)');
	});

	it('uses readings outside the whole cluster when a reading falls between its events', async () => {
		const el = render({
			samples: [
				sample({ videoTimeS: 100, gold: 1000 }),
				sample({ videoTimeS: 122, gold: 1500 }),
				sample({ videoTimeS: 150, gold: 2200 })
			],
			markers: [
				marker({ kind: 'kill', videoTimeS: 120 }),
				marker({ kind: 'dragon', videoTimeS: 124 })
			]
		});
		widen(el, 400);
		expect(el.querySelectorAll('.marker-glyph')).toHaveLength(1);

		const tooltip = await openTooltip(el);
		expect(tooltip!.querySelectorAll('.tooltip-row')).toHaveLength(2);
		const value = tooltip!.querySelector('.tooltip-gold span:last-child');
		expect(value?.textContent).toBe('+1.2k');
	});

	it.each([
		['blue', 1000, 2200, '+1.2k', 'var(--color-team-blue)'],
		['blue', 2200, 1000, '-1.2k', 'var(--color-team-red)'],
		['red', 1000, 2200, '+1.2k', 'var(--color-team-blue)'],
		['red', 2200, 1000, '-1.2k', 'var(--color-team-red)'],
		['blue', 1500, 1500, '0', 'var(--color-text-2)']
	] as const)(
		'draws %s swing (%s -> %s) as %s in %s',
		async (side, before, after, text, colour) => {
			const el = render({
				side,
				samples: [
					sample({ videoTimeS: 100, gold: before }),
					sample({ videoTimeS: 150, gold: after })
				],
				markers: [marker({ videoTimeS: 120 })]
			});
			widen(el);

			const tooltip = await openTooltip(el);
			const value = tooltip!.querySelector('.tooltip-gold span:last-child')!;
			expect(value.textContent).toBe(text);
			expect(value.getAttribute('style')).toContain(colour);
		}
	);

	it.each(['none', 'kills', 'cs'] as const)(
		'draws the gold swing line even when metric is %s',
		async (metric) => {
			const el = render({
				metric,
				samples: [
					sample({ videoTimeS: 100, gold: 500, kills: 1, cs: 10 }),
					sample({ videoTimeS: 150, gold: 1700, kills: 2, cs: 20 })
				],
				markers: [marker({ videoTimeS: 120 })]
			});
			widen(el);

			const tooltip = await openTooltip(el);
			expect(tooltip!.querySelector('.tooltip-gold span:last-child')?.textContent).toBe('+1.2k');
		}
	);

	it('omits the gold swing line when side is null or there are no gold readings', async () => {
		for (const over of [
			{
				side: null,
				samples: [sample({ videoTimeS: 100, gold: 500 }), sample({ videoTimeS: 150, gold: 1700 })]
			},
			{
				side: 'blue' as const,
				samples: [
					sample({ videoTimeS: 100, kills: 1, cs: 10 }),
					sample({ videoTimeS: 150, kills: 2, cs: 20 })
				]
			}
		]) {
			const el = render({
				...over,
				markers: [marker({ kind: 'kill', videoTimeS: 120 })]
			});
			widen(el);

			const tooltip = await openTooltip(el);
			expect(tooltip!.querySelectorAll('.tooltip-row')).toHaveLength(1);
			expect(tooltip!.querySelector('.tooltip-gold')).toBeNull();
			expect(tooltip!.textContent).not.toContain('Gold swing');

			await unmount(instance!, { outro: false });
			instance = null;
			el.remove();
			host = null;
		}
	});
});

describe('the pointer on the track', () => {
	it('starts a scrub on a press, but not on a glyph', () => {
		const onscrubstart = vi.fn();
		const el = render({ markers: [marker({ videoTimeS: 90 })], onscrubstart });
		track(el).dispatchEvent(new Event('pointerdown', { bubbles: true }));
		expect(onscrubstart).toHaveBeenCalledTimes(1);
		el.querySelector('.marker-glyph')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
		expect(onscrubstart).toHaveBeenCalledTimes(1);
	});

	it('reports a move to onscrub', () => {
		const onscrub = vi.fn();
		const el = render({ onscrub });
		track(el).dispatchEvent(new Event('pointermove', { bubbles: true }));
		expect(onscrub).toHaveBeenCalledTimes(1);
		expect(onscrub.mock.calls[0]![0]).toBe(track(el));
	});

	it('has the pointer styles when it takes input', () => {
		const el = render();
		expect(track(el).classList.contains('cursor-pointer')).toBe(true);
		expect(track(el).classList.contains('touch-none')).toBe(true);
	});
});

describe('without onseek', () => {
	it('draws marks, not buttons, and still scrubs', () => {
		const onscrubstart = vi.fn();
		const el = render({ onseek: undefined, onscrubstart, markers: [marker({ videoTimeS: 90 })] });
		expect(el.querySelector('button.marker-glyph')).toBeNull();
		const marks = el.querySelectorAll('span.marker-glyph');
		expect(marks).toHaveLength(1);
		expect(marks[0]!.getAttribute('aria-label')).toContain('1:30');
		track(el).dispatchEvent(new Event('pointerdown', { bubbles: true }));
		expect(onscrubstart).toHaveBeenCalledTimes(1);
	});
});

describe('without scrub callbacks', () => {
	it('takes no pointer input and has no pointer styles', () => {
		const el = render({ onscrub: undefined, onscrubstart: undefined });
		const body = track(el);
		expect(() => {
			body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
			body.dispatchEvent(new Event('pointermove', { bubbles: true }));
		}).not.toThrow();
		expect(body.classList.contains('cursor-pointer')).toBe(false);
		expect(body.classList.contains('touch-none')).toBe(false);
	});
});

describe('the layer', () => {
	const layerOf = createRawSnippetFor();

	function createRawSnippetFor() {
		return createRawSnippet<[{ fraction: (t: number) => number }]>((arg) => ({
			render: () =>
				`<i class="layered" data-a="${arg().fraction(150)}" data-b="${arg().fraction(900)}"></i>`
		}));
	}

	it('is drawn inside the track after the markers and before the ruler', () => {
		const el = render({ layer: layerOf });
		const body = track(el);
		const layered = body.querySelector('.layered');
		expect(layered).not.toBeNull();
		const glyphs = body.querySelector('.timeline-glyphs')!;
		const ruler = body.querySelector('.timeline-ruler')!;
		expect(glyphs.compareDocumentPosition(layered!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(layered!.compareDocumentPosition(ruler) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('is given the fraction of the window, clamped to it', () => {
		const layered = render({ layer: layerOf }).querySelector<HTMLElement>('.layered')!;
		expect(Number(layered.dataset.a)).toBe(0.25);
		expect(Number(layered.dataset.b)).toBe(1);
	});

	it('follows the window when it changes', () => {
		host = document.createElement('div');
		document.body.append(host);
		const props = reactive({ window: viewingWindow(0, 600, 600) });
		instance = mount(LayeredTimeline, { target: host, props });
		expect(host.querySelector<HTMLElement>('.layered')!.dataset.a).toBe('0.25');

		props.window = viewingWindow(0, 300, 300);
		flushSync();
		expect(host.querySelector<HTMLElement>('.layered')!.dataset.a).toBe('0.5');
	});
});

describe('the link picker', () => {
	const goldSamples = [sample({ gold: 1, videoTimeS: 1 }), sample({ gold: 2, videoTimeS: 2 })];
	const ownRows: OwnSample[] = [
		{ videoTimeS: 0, gold: 1, cs: 1, level: 1 },
		{ videoTimeS: 300, gold: 5, cs: 9, level: 4 },
		{ videoTimeS: 600, gold: 9, cs: 3, level: 8 }
	];
	const links = (el: HTMLElement) => [...el.querySelectorAll<HTMLAnchorElement>('nav a')];

	/** Clicks, and reports whether anything had cancelled it by the end of the bubble phase. */
	function click(a: HTMLElement, init: MouseEventInit) {
		let prevented = false;
		const spy = (e: Event) => {
			prevented = e.defaultPrevented;
			// jsdom would otherwise try to navigate.
			e.preventDefault();
		};
		window.addEventListener('click', spy);
		a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
		window.removeEventListener('click', spy);
		return prevented;
	}

	it('calls onmetric on a plain click and cancels the navigation', () => {
		const onmetric = vi.fn();
		const el = render({ samples: goldSamples, onmetric, metricHref: (m) => `?metric=${m}` });
		const cs = links(el).find((a) => a.textContent === 'CS')!;
		expect(click(cs, { button: 0 })).toBe(true);
		expect(onmetric).toHaveBeenCalledExactlyOnceWith('cs');
	});

	it('leaves a Ctrl-click and a middle click to the browser', () => {
		const onmetric = vi.fn();
		const el = render({ samples: goldSamples, onmetric, metricHref: (m) => `?metric=${m}` });
		const cs = links(el).find((a) => a.textContent === 'CS')!;
		expect(click(cs, { button: 0, ctrlKey: true })).toBe(false);
		expect(click(cs, { button: 1 })).toBe(false);
		expect(onmetric).not.toHaveBeenCalled();
	});

	it('redraws as an own curve when switched to my-cs', () => {
		host = document.createElement('div');
		document.body.append(host);
		const props = reactive({
			markers: [] as TimelineMarker[],
			samples: goldSamples,
			own: ownRows,
			side: 'blue' as Side | null,
			metric: 'gold' as MetricKey,
			window: viewingWindow(0, 600, 600),
			currentTimeS: 0,
			metricHref: (m: MetricKey) => `?metric=${m}`
		});
		instance = mount(Timeline, { target: host, props });
		const before = host.querySelector('.tl-line')!.getAttribute('d');
		expect(host.querySelector('.tl-baseline')).not.toBeNull();

		props.metric = 'my-cs';
		flushSync();
		expect(host.querySelector('.tl-line')!.getAttribute('d')).not.toBe(before);
		expect(host.querySelector('.tl-baseline')).toBeNull();
		const fill = host.querySelector('.tl-area-own')!.getAttribute('fill')!;
		const id = fill.match(/^url\(#(.+)\)$/)![1]!;
		expect(id).toMatch(/-fill-own$/);
		expect(host.querySelector('svg.timeline-graph')!.querySelector(`[id="${id}"]`)).not.toBeNull();
	});
});

describe('focus after a press on a marker', () => {
	const press = (detail: number) => {
		const seeks: number[] = [];
		const el = render({
			markers: [marker({ videoTimeS: 90 })],
			onseek: (t: number) => seeks.push(t)
		});
		const glyph = el.querySelector<HTMLButtonElement>('.marker-glyph')!;
		glyph.focus();
		glyph.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
		return { seeks, focused: document.activeElement === glyph };
	};

	it('lets go after a pointer press, and still seeks', () => {
		expect(press(1)).toEqual({ seeks: [90], focused: false });
	});

	it('keeps it on the click Enter raises, and seeks', () => {
		expect(press(0)).toEqual({ seeks: [90], focused: true });
	});
});

describe("the layer's tooltip", () => {
	it("shows the app's text in the markers' own box, as text, and closes", () => {
		host = document.createElement('div');
		document.body.append(host);
		instance = mount(TippedTimeline, { target: host });
		const pin = host.querySelector('.pin')!;
		const tooltip = host.querySelector<HTMLElement>('.timeline-tooltip')!;
		expect(tooltip.hidden).toBe(true);

		pin.dispatchEvent(new MouseEvent('mouseenter'));
		flushSync();
		expect(tooltip.hidden).toBe(false);
		expect(tooltip.querySelector('.tip-text')?.textContent).toBe('n1: A <b>note</b>');

		pin.dispatchEvent(new MouseEvent('mouseleave'));
		flushSync();
		expect(tooltip.hidden).toBe(true);
	});

	it('shows a long unbroken note whole, scrolls when it overflows, and shares the track parent', async () => {
		const unbroken = 'a'.repeat(120);
		const says = `Watch ${unbroken} carefully`;
		host = document.createElement('div');
		document.body.append(host);
		instance = mount(TippedTimeline, { target: host, props: { says } });
		const pin = host.querySelector('.pin')!;
		const tooltip = host.querySelector<HTMLElement>('.timeline-tooltip')!;
		const body = track(host);
		expect(tooltip.parentElement).toBe(body.parentElement);

		resizeTo(body, 294);
		flushSync();

		const hoverPin = async (overflows: boolean) => {
			pin.dispatchEvent(new MouseEvent('mouseenter'));
			await Promise.resolve();
			Object.defineProperty(tooltip, 'offsetWidth', { value: 294, configurable: true });
			Object.defineProperty(tooltip, 'scrollHeight', {
				value: overflows ? 400 : 80,
				configurable: true
			});
			Object.defineProperty(tooltip, 'clientHeight', { value: 224, configurable: true });
			pin.dispatchEvent(new MouseEvent('mouseenter'));
			await Promise.resolve();
		};

		await hoverPin(false);
		expect(tooltip.querySelector('.tip-text')?.textContent).toBe(`n1: ${says}`);
		expect(tooltip.dataset.scrollable).toBe('false');

		await hoverPin(true);
		expect(tooltip.dataset.scrollable).toBe('true');
	});

	it('keeps the gold swing line out of a pin tooltip while showing it on a marker tooltip', async () => {
		host = document.createElement('div');
		document.body.append(host);
		instance = mount(TippedTimeline, {
			target: host,
			props: {
				markers: [marker({ kind: 'kill', videoTimeS: 150 })],
				samples: [
					sample({ videoTimeS: 120, gold: 500 }),
					sample({ videoTimeS: 180, gold: 1700 })
				],
				onseek: () => {}
			}
		});
		const body = track(host);
		resizeTo(body, 400);
		flushSync();

		const tooltip = host.querySelector<HTMLElement>('.timeline-tooltip')!;
		const glyph = host.querySelector<HTMLElement>('.marker-glyph')!;
		const pin = host.querySelector<HTMLElement>('.pin')!;

		glyph.dispatchEvent(new MouseEvent('mouseenter'));
		await Promise.resolve();
		expect(tooltip.hidden).toBe(false);
		expect(tooltip.querySelector('.tooltip-gold')?.textContent).toContain('+1.2k');

		glyph.dispatchEvent(new MouseEvent('mouseleave'));
		flushSync();
		expect(tooltip.hidden).toBe(true);

		pin.dispatchEvent(new MouseEvent('mouseenter'));
		await Promise.resolve();
		expect(tooltip.hidden).toBe(false);
		expect(tooltip.querySelector('.tip-text')?.textContent).toBe('n1: A <b>note</b>');
		expect(tooltip.querySelector('.tooltip-gold')).toBeNull();
		expect(tooltip.textContent).not.toContain('Gold swing');
	});
});

describe('a window with no length', () => {
	const none = () => viewingWindow(0, null, 0);

	function renderReactive(window: Props['window']) {
		host = document.createElement('div');
		document.body.append(host);
		const props = reactive({
			markers: [marker({ videoTimeS: 60 }), marker({ kind: 'death', videoTimeS: 300 })],
			samples: [sample({ gold: -1000, videoTimeS: 0 }), sample({ gold: 2000, videoTimeS: 600 })],
			side: 'blue' as Side | null,
			metric: 'gold' as MetricKey,
			window,
			currentTimeS: 0,
			onseek: () => {},
			layer: createRawSnippet<[{ fraction: (t: number) => number }]>((arg) => ({
				render: () => `<i class="layered" data-a="${arg().fraction(150)}"></i>`
			}))
		});
		instance = mount(Timeline, { target: host, props });
		return { el: host, props };
	}

	it('draws an empty track until there is a length, then everything', () => {
		const { el, props } = renderReactive(none());
		expect(el.querySelectorAll('.marker-glyph')).toHaveLength(0);
		expect(el.querySelector('.timeline-graph')).toBeNull();
		expect(el.querySelector('.layered')).toBeNull();
		expect(track(el).classList.contains('h-28')).toBe(true);

		props.window = viewingWindow(0, 600, 600);
		flushSync();
		expect(el.querySelectorAll('.marker-glyph')).toHaveLength(2);
		expect(el.querySelector('.timeline-graph')).not.toBeNull();
		expect(el.querySelector<HTMLElement>('.layered')!.dataset.a).toBe('0.25');
		expect(track(el).classList.contains('h-28')).toBe(true);
	});

	it('closes an open tooltip when the length goes away', () => {
		const { el, props } = renderReactive(viewingWindow(0, 600, 600));
		const tooltip = el.querySelector<HTMLElement>('.timeline-tooltip')!;
		el.querySelector('.marker-glyph')!.dispatchEvent(new MouseEvent('mouseenter'));
		flushSync();
		expect(tooltip.hidden).toBe(false);

		// The glyph goes with no `mouseleave`.
		props.window = none();
		flushSync();
		expect(tooltip.hidden).toBe(true);

		props.window = viewingWindow(0, 600, 600);
		flushSync();
		expect(tooltip.hidden).toBe(true);
	});
});

describe('the picker on a narrow card', () => {
	const teamRows = [
		sample({ videoTimeS: 0, gold: -1000, kills: 0, cs: 0 }),
		sample({ videoTimeS: 600, gold: 2000, kills: 3, cs: 10 })
	];
	const ownRows: OwnSample[] = [
		{ videoTimeS: 0, gold: 500, cs: 0, level: 1 },
		{ videoTimeS: 600, gold: 9000, cs: 100, level: 12 }
	];
	const SEVEN = ['Gold', 'Kills', 'CS', 'Your gold', 'Your CS', 'Your level', 'Off'];
	const href = (m: MetricKey) => `?metric=${m}`;

	function renderPicker(over: Partial<Props> = {}, parent: HTMLElement = document.body) {
		host = document.createElement('div');
		parent.append(host);
		const props = reactive({
			markers: [],
			samples: teamRows,
			own: ownRows,
			side: 'blue' as Side | null,
			metric: 'gold' as MetricKey,
			window: viewingWindow(0, 600, 600),
			currentTimeS: 0,
			...over
		} as Props & Record<string, unknown>);
		instance = mount(Timeline, { target: host, props });
		flushSync();
		return { el: host, props };
	}

	/** The head's width first, as the copy is only drawn once it is known. */
	function measure(el: HTMLElement, head: number, copy: number) {
		resizeTo(el.querySelector('.timeline-head')!, head);
		flushSync();
		resizeTo(el.querySelector('.timeline-picker-copy')!, copy);
		flushSync();
	}

	const selectOf = (el: HTMLElement) => el.querySelector<HTMLSelectElement>('.timeline-metric select');
	const labels = (nodes: Iterable<Element>) => [...nodes].map((n) => n.textContent);

	/** As a person does it: on a focused select, which Svelte treats differently. */
	function pick(el: HTMLElement, value: MetricKey) {
		const select = selectOf(el)!;
		select.focus();
		select.value = value;
		select.dispatchEvent(new Event('change', { bubbles: true }));
		flushSync();
	}

	function narrowPicker(over: Partial<Props> = {}, parent?: HTMLElement) {
		const rendered = renderPicker(over, parent);
		measure(rendered.el, 294, 500);
		return rendered;
	}

	it('is the row until something is measured', () => {
		const { el } = renderPicker({ onmetric: () => {} });
		expect(selectOf(el)).toBeNull();
		expect(items(el)).toHaveLength(7);
		expect(el.querySelector('.timeline-picker-copy')).toBeNull();
	});

	it.each([
		['equal widths', 294, true],
		['one pixel to spare', 295, false]
	])('at %s is a Select: %s px, %s', (_, head, isSelect) => {
		const { el } = renderPicker({ onmetric: () => {} });
		measure(el, head, 294);
		expect(selectOf(el) !== null).toBe(isSelect);
		expect(el.querySelector('[role="radiogroup"]') === null).toBe(isSelect);
		expect(el.querySelectorAll('.timeline-metric')).toHaveLength(1);
	});

	it('is decided by what the offered metrics need', () => {
		// jsdom has no layout, so the copy is given a width per item.
		const perItem = 70;
		for (const [own, isSelect] of [
			[ownRows, true],
			[[], false]
		] as const) {
			const { el } = renderPicker({ own, onmetric: () => {} });
			resizeTo(el.querySelector('.timeline-head')!, 400);
			flushSync();
			const count = el.querySelector('.timeline-picker-copy')!.children.length;
			expect(count).toBe(isSelect ? 7 : 4);
			measure(el, 400, count * perItem);
			expect(selectOf(el) !== null).toBe(isSelect);
			void unmount(instance!, { outro: false });
			instance = null;
			el.remove();
		}
	});

	it('stays put while nothing changes, and goes back to the row with room', () => {
		const { el } = narrowPicker({ onmetric: () => {} });
		const select = selectOf(el);
		measure(el, 294, 500);
		expect(selectOf(el)).toBe(select);
		measure(el, 800, 500);
		expect(selectOf(el)).toBeNull();
		expect(items(el)).toHaveLength(7);
	});

	it('offers the same choices, labelled, with the unavailable ones disabled', () => {
		const { el } = renderPicker({ side: null, metric: 'my-gold', onmetric: () => {} });
		const row = items(el);
		measure(el, 294, 500);
		const select = selectOf(el)!;
		expect(select.getAttribute('aria-label')).toBe('Metric');
		expect(labels(select.options)).toEqual(SEVEN);
		expect(labels(select.options)).toEqual(labels(row));
		expect(labels([...select.options].filter((o) => o.disabled))).toEqual(['Gold', 'Kills', 'CS']);
		expect(select.value).toBe('my-gold');
		// The copy is not a second picker.
		const copy = el.querySelector('.timeline-picker-copy')!;
		expect(copy.closest('.timeline-metric')).toBeNull();
		expect(copy.closest('[aria-hidden="true"]')).not.toBeNull();
		expect(copy.querySelector('a, button, [role]')).toBeNull();
	});

	it('is hidden when there is no data', () => {
		const { el } = narrowPicker({ samples: [], own: [], onmetric: () => {} });
		expect(picker(el)?.hidden).toBe(true);
	});

	it('reports a choice, and shows it once the app takes it', () => {
		const onmetric = vi.fn();
		const { el, props } = narrowPicker({ onmetric: () => {} });
		props.onmetric = (m: MetricKey) => {
			onmetric(m);
			props.metric = m;
		};
		flushSync();
		pick(el, 'cs');
		expect(onmetric).toHaveBeenCalledExactlyOnceWith('cs');
		expect(selectOf(el)!.value).toBe('cs');
	});

	it('shows the old metric when the app refuses, also after the metrics change', async () => {
		const onmetric = vi.fn();
		const { el, props } = narrowPicker({ onmetric });
		pick(el, 'cs');
		expect(onmetric).toHaveBeenCalledExactlyOnceWith('cs');
		expect(selectOf(el)!.value).toBe('gold');

		props.own = [];
		flushSync();
		// Svelte's `MutationObserver` for the options.
		await Promise.resolve();
		expect(selectOf(el)!.options).toHaveLength(4);
		expect(selectOf(el)!.value).toBe('gold');
	});

	it('is left right by a callback that throws', () => {
		const thrown: unknown[] = [];
		const catcher = (e: ErrorEvent) => {
			thrown.push(e.error);
			e.preventDefault();
		};
		globalThis.addEventListener('error', catcher);
		try {
			const { el, props } = narrowPicker({
				onmetric: () => {
					throw new Error('no');
				}
			});
			pick(el, 'cs');
			expect(thrown).toHaveLength(1);
			expect(selectOf(el)!.value).toBe('gold');
			props.metric = 'kills';
			flushSync();
			expect(selectOf(el)!.value).toBe('kills');
		} finally {
			globalThis.removeEventListener('error', catcher);
		}
	});

	/** Every click that reaches the top, with navigation stopped. */
	function clicksDuring(act: () => void) {
		const clicks: { target: EventTarget | null; cancelable: boolean; connected: boolean }[] = [];
		const catcher = (e: Event) => {
			const target = e.target as Node;
			clicks.push({ target, cancelable: e.cancelable, connected: target.isConnected });
			e.preventDefault();
		};
		globalThis.addEventListener('click', catcher);
		try {
			act();
		} finally {
			globalThis.removeEventListener('click', catcher);
		}
		return clicks;
	}

	it('follows the link by a click, with metricHref alone', () => {
		const { el } = narrowPicker({ metricHref: href });
		const clicks = clicksDuring(() => pick(el, 'cs'));
		expect(clicks).toHaveLength(1);
		const link = clicks[0]!.target as HTMLAnchorElement;
		expect(link.getAttribute('href')).toBe('?metric=cs');
		expect(clicks[0]).toMatchObject({ cancelable: true, connected: true });
		expect(link.closest('.timeline-metric')).toBeNull();
		expect(selectOf(el)!.value).toBe('gold');
	});

	it('calls onmetric and follows no link, with both', () => {
		const onmetric = vi.fn();
		const { el } = narrowPicker({ onmetric, metricHref: href });
		const clicks = clicksDuring(() => pick(el, 'cs'));
		expect(onmetric).toHaveBeenCalledExactlyOnceWith('cs');
		expect(clicks).toHaveLength(0);
		expect(el.querySelector('.timeline-head a')).toBeNull();
	});

	it('is right after a form reset once the app next changes the metric', () => {
		const form = document.createElement('form');
		document.body.append(form);
		try {
			const { el, props } = narrowPicker({ onmetric: () => {} }, form);
			form.reset();
			flushSync();
			props.metric = 'kills';
			flushSync();
			expect(selectOf(el)!.value).toBe('kills');
		} finally {
			form.remove();
		}
	});
});

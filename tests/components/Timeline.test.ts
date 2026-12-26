import { compile } from '@tailwindcss/node';
import { join } from 'node:path';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Timeline from '../../src/lib/components/Timeline.svelte';
import TwoTimelines from '../support/TwoTimelines.svelte';
import type { AdvantageSample, OwnSample, Side, TimelineMarker } from '../../src/lib/timeline/types.js';
import { ASSUMED_TRACK_WIDTH_PX } from '../../src/lib/timeline/clusters.js';
import { formatTime } from '../../src/lib/timeline/format.js';
import { GLYPH_EDGE, glyphUnits } from '../../src/lib/timeline/lane.js';
import { rulerLabels, rulerLabelStep } from '../../src/lib/timeline/graph.js';
import { viewingWindow, windowFraction } from '../../src/lib/timeline/window.js';

const samples: AdvantageSample[] = [
	{ videoTimeS: 0, gold: -1000, kills: 0, cs: 0 },
	{ videoTimeS: 600, gold: 2000, kills: 3, cs: 10 }
];
const markers: TimelineMarker[] = [
	{ kind: 'kill', videoTimeS: 60 },
	{ kind: 'death', videoTimeS: 300 },
	{ kind: 'dragon', videoTimeS: 500 }
];

function props(over: Record<string, unknown> = {}) {
	return {
		markers,
		samples,
		side: 'blue' as Side | null,
		metric: 'gold' as const,
		window: viewingWindow(0, 600, 600),
		currentTimeS: 0,
		...over
	};
}

const count = (text: string, needle: string) => text.split(needle).length - 1;

describe('Timeline on the server, with no callbacks', () => {
	it('draws the curve, the ruler and every marker', () => {
		const { body } = render(Timeline, { props: props() });
		expect(body).toContain('timeline-graph');
		expect(body).toContain('tl-line');
		expect(body).toContain('ruler-label');
		expect(body).toContain('0:00');
		// Three markers, far enough apart at the assumed width to stay three.
		expect(count(body, 'marker-glyph btn')).toBe(3);
	});

	it('draws the playhead from its props', () => {
		const { body } = render(Timeline, { props: props({ currentTimeS: 300 }) });
		expect(body).toMatch(/timeline-playhead[^>]*left:50\.000%/);
		expect(body).toContain('5:00');
	});

	it('uses blue for our team and red for the enemy whichever side we played', () => {
		for (const side of ['blue', 'red'] as const) {
			const { body } = render(Timeline, { props: props({ side }) });
			expect(body, side).toContain('--tl-ours:var(--color-team-blue)');
			expect(body, side).toContain('--tl-theirs:var(--color-team-red)');
			expect(body, side).not.toContain('timeline-legend');
		}
	});

	it('tints a glyph by whose way its marker went, whichever side we played', () => {
		const dragon = { kind: 'dragon', videoTimeS: 300 };
		for (const side of ['blue', 'red'] as const) {
			for (const [marker, tint] of [
				[dragon, 'team-blue'],
				[{ ...dragon, ours: false }, 'team-red']
			] as const) {
				const { body } = render(Timeline, { props: props({ side, markers: [marker] }) });
				const style = body.match(/class="marker-glyph[^"]*"[^>]*style="([^"]*)"/)![1];
				expect(style, side).toContain(`--marker-tint:var(--color-${tint})`);
			}
		}
	});

	it('draws no curve and says why when the side is unknown', () => {
		const { body } = render(Timeline, { props: props({ side: null }) });
		expect(body).toContain('Team side unknown — diff unavailable');
		expect(body).not.toContain('timeline-graph');
	});

	it('draws no button at all', () => {
		const { body } = render(Timeline, { props: props() });
		expect(body).not.toContain('<button');
		expect(body).not.toContain('timeline-metric');
	});

	it('names each marker for a screen reader, once, without a button', () => {
		const { body } = render(Timeline, { props: props() });
		expect(body).toMatch(/role="img"[^>]*aria-label="[^"]*at 1:00"/);
		expect(body).toContain('at 5:00');
	});

	it('takes no pointer input on the track', () => {
		const { body } = render(Timeline, { props: props() });
		expect(body).not.toContain('cursor-pointer');
		expect(body).not.toContain('touch-none');
	});
});

describe('Timeline on the server, with callbacks', () => {
	it('draws the picker and a button for each marker', () => {
		const { body } = render(Timeline, {
			props: props({
				onmetric: () => {},
				onseek: () => {},
				onscrub: () => {},
				onscrubstart: () => {}
			})
		});
		expect(body).toContain('timeline-metric');
		expect(count(body, '<button type="button" class="marker-glyph')).toBe(3);
		expect(body).toContain('cursor-pointer');
	});
});

describe('the layer', () => {
	it('is drawn inside the track after the markers, given the window fraction', () => {
		const layer = createRawSnippet<[{ fraction: (t: number) => number }]>((arg) => ({
			render: () =>
				`<i class="layered" data-a="${arg().fraction(150)}" data-b="${arg().fraction(900)}"></i>`
		}));
		const { body } = render(Timeline, { props: props({ layer }) });
		expect(body).toContain('class="layered" data-a="0.25" data-b="1"');
		const at = (s: string) => body.indexOf(s);
		expect(at('timeline-glyphs')).toBeGreaterThan(at('timeline-body'));
		expect(at('class="layered"')).toBeGreaterThan(at('timeline-glyphs'));
		expect(at('timeline-ruler')).toBeGreaterThan(at('class="layered"'));
	});
});

const own: OwnSample[] = [
	{ videoTimeS: 0, gold: 500, cs: 0, level: 1 },
	{ videoTimeS: 600, gold: 9000, cs: 100, level: 12 }
];
const href = (m: string) => `?metric=${m}&t=120`;
const pickerOf = (body: string) =>
	body.match(/<nav[^>]*aria-label="Metric"[\s\S]*?<\/nav>/)?.[0] ?? '';

describe('the link picker', () => {
	it('is a link per enabled metric, with the chosen one current', () => {
		const { body } = render(Timeline, {
			props: props({ own, metricHref: href, metric: 'my-cs', side: 'blue' })
		});
		const nav = pickerOf(body);
		expect(nav).not.toBe('');
		expect(nav).not.toContain('<button');
		expect(nav).not.toContain('role="radio');
		for (const m of ['gold', 'kills', 'cs', 'my-gold', 'my-cs', 'my-level', 'none']) {
			expect(nav).toContain(`href="?metric=${m}&amp;t=120"`);
		}
		expect(count(nav, 'aria-current="true"')).toBe(1);
		const current = (nav.match(/<a [^>]*aria-current="true"[^>]*>/) ?? [''])[0];
		expect(current).toContain('href="?metric=my-cs&amp;t=120"');
	});

	it('is radio buttons with onmetric alone, and absent with neither', () => {
		const radios = render(Timeline, { props: props({ onmetric: () => {} }) }).body;
		expect(radios).toContain('role="radiogroup"');
		expect(radios).not.toContain('<nav');
		expect(render(Timeline, { props: props({ own }) }).body).not.toContain('aria-label="Metric"');
	});

	it('has an item with no href for each team metric when the side is unknown', () => {
		const { body } = render(Timeline, {
			props: props({ own, metricHref: href, metric: 'my-gold', side: null })
		});
		const nav = pickerOf(body);
		const anchors = nav.match(/<a [^>]*>[^<]*<\/a>/g) ?? [];
		const disabled = anchors.filter((tag) => tag.includes('aria-disabled="true"'));
		expect(disabled.map((tag) => tag.replace(/<[^>]*>/g, ''))).toEqual(['Gold', 'Kills', 'CS']);
		for (const tag of disabled) {
			expect(tag).not.toContain('href');
			expect(tag).toContain('opacity-50');
			expect(tag).toContain('cursor-not-allowed');
		}
		expect(nav).toContain('href="?metric=my-gold&amp;t=120"');
		expect(nav).toContain('href="?metric=none&amp;t=120"');
	});

	it('draws an own curve with no side and no legend', () => {
		const { body } = render(Timeline, { props: props({ own, metric: 'my-gold', side: null }) });
		expect(body).toContain('tl-area-own');
		expect(body).not.toContain('timeline-legend');
		expect(body).toContain('Your gold');
	});
});

describe('the slider', () => {
	const svgOf = (body: string) => body.match(/<svg[^>]*>/)?.[0] ?? '';

	it('is the graph, with a label and four values and no hidden flag, given onseek', () => {
		const { body } = render(Timeline, {
			props: props({ onseek: () => {}, currentTimeS: 300 })
		});
		const svg = svgOf(body);
		expect(svg).toContain('role="slider"');
		expect(svg).toContain('tabindex="0"');
		expect(svg).toContain('aria-label="Gold difference over the recording"');
		expect(svg).toContain('aria-valuemin="0"');
		expect(svg).toContain('aria-valuemax="600"');
		expect(svg).toContain('aria-valuenow="300"');
		expect(svg).toContain('aria-valuetext="5:00, gold -1.0k"');
		expect(svg).not.toContain('aria-hidden');
		const graph = body.match(/<svg[\s\S]*?<\/svg>/)![0];
		expect(graph).not.toContain('<button');
		expect(body.match(/class="timeline-body[^>]*>/)![0]).not.toContain('role=');
	});

	it('is not there without onseek, and the graph stays hidden', () => {
		const { body } = render(Timeline, { props: props() });
		expect(body).not.toContain('role="slider"');
		expect(svgOf(body)).toContain('aria-hidden="true"');
		expect(svgOf(body)).not.toContain('aria-valuenow');
	});

	it('is not there when no curve is drawn', () => {
		const { body } = render(Timeline, { props: props({ onseek: () => {}, side: null }) });
		expect(body).not.toContain('role="slider"');
	});

	it('names an own metric', () => {
		const { body } = render(Timeline, {
			props: props({ own, metric: 'my-level', onseek: () => {}, currentTimeS: 600 })
		});
		expect(svgOf(body)).toContain('aria-label="Your level over the recording"');
		expect(svgOf(body)).toContain('aria-valuetext="10:00, level 12"');
	});

	it('says the time the playhead label shows, for a window that starts late', () => {
		const { body } = render(Timeline, {
			props: props({ onseek: () => {}, window: { start: 90, end: 600, span: 510 }, currentTimeS: 210 })
		});
		const label = body.match(/timeline-playhead-time[^>]*>([^<]*)</)![1];
		expect(label).toBe('2:00');
		expect(svgOf(body)).toContain(`aria-valuetext="${label}, gold`);
	});

	it('keeps the value inside the range in the lead-in and past the end', () => {
		const w = { start: 90, end: 600, span: 510 };
		const before = render(Timeline, {
			props: props({ onseek: () => {}, window: w, currentTimeS: 40 })
		}).body;
		expect(svgOf(before)).toContain('aria-valuenow="90"');
		const after = render(Timeline, {
			props: props({ onseek: () => {}, window: w, currentTimeS: 900 })
		}).body;
		expect(svgOf(after)).toContain('aria-valuenow="600"');
	});
});

describe('SVG ids', () => {
	it('are shared by no two timelines on a page, and every url names one', () => {
		const { body } = render(TwoTimelines, {
			props: { window: viewingWindow(0, 600, 600), samples, own }
		});
		const [first, second] = body.split('<div class="vod-timeline').slice(1);
		const ids = (html: string) => [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
		const a = ids(first!);
		const b = ids(second!);
		expect(a.length).toBeGreaterThan(0);
		expect(b.length).toBeGreaterThan(0);
		expect(a.filter((id) => b.includes(id))).toEqual([]);
		for (const html of [first!, second!]) {
			const mine = ids(html);
			const urls = [...html.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]!);
			expect(urls.length).toBeGreaterThan(0);
			for (const u of urls) expect(mine).toContain(u);
		}
		expect(a.some((id) => id.endsWith('-clip-ahead'))).toBe(true);
		expect(b.some((id) => id.endsWith('-fill-own'))).toBe(true);
	});

	// Two curves of the same kind draw the same id names, so only the instance
	// prefix keeps them apart.
	it.each([
		['gold', 'gold'],
		['my-gold', 'my-gold']
	] as const)('are shared by no two %s timelines either', (m1, m2) => {
		const { body } = render(TwoTimelines, {
			props: { window: viewingWindow(0, 600, 600), samples, own, metrics: [m1, m2] }
		});
		const [first, second] = body.split('<div class="vod-timeline').slice(1);
		const ids = (html: string) => [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
		const a = ids(first!);
		expect(a.length).toBeGreaterThan(0);
		expect(a.filter((id) => ids(second!).includes(id))).toEqual([]);
	});
});

describe('the own curve heading', () => {
	it('shows the own value at the playhead and at the end', () => {
		const { body } = render(Timeline, {
			props: props({ own, metric: 'my-gold', side: null, currentTimeS: 300 })
		});
		const figures = body.match(/timeline-figures[\s\S]*?<\/p>/)![0];
		expect(figures).toContain('Your gold');
		expect(figures).toContain('500<span class="text-muted">');
		expect(figures).toContain('9,000<span class="text-muted">');
	});
});

describe('the head at phone width', () => {
	const classOf = (body: string, marker: string) =>
		(body.match(new RegExp(`<[^>]*class="[^"]*${marker}[^"]*"`)) ?? [''])[0];

	it('wraps, with a growing figures column and a picker that stays inside the card', () => {
		for (const extra of [{ onmetric: () => {} }, { metricHref: (m: string) => `?m=${m}` }]) {
			const { body } = render(Timeline, { props: props(extra) });
			expect(classOf(body, 'timeline-head')).toContain('flex-wrap');
			const figures = classOf(body, 'min-w-0');
			expect(figures).toContain('flex-1');
			expect(figures).toContain('basis-64');
			expect(classOf(body, 'timeline-metric')).toContain('max-w-full');
			// The figures column comes first, then the picker.
			expect(body.indexOf('timeline-figures')).toBeGreaterThan(-1);
			expect(body.indexOf('timeline-figures')).toBeLessThan(body.indexOf('timeline-metric'));
		}
	});

	it('keeps the summary before the picker when there is no curve', () => {
		const { body } = render(Timeline, {
			props: props({ metric: 'none', onmetric: () => {} })
		});
		expect(body.indexOf('timeline-summary')).toBeGreaterThan(-1);
		expect(body.indexOf('timeline-summary')).toBeLessThan(body.indexOf('timeline-metric'));
	});
});

describe('the picker before it is measured', () => {
	const hrefs = (m: string) => `?metric=${m}`;
	const headOf = (body: string) =>
		body.slice(body.indexOf('timeline-head'), body.indexOf('timeline-body'));

	it.each([
		['links', { metricHref: hrefs }],
		['links, with onmetric too', { metricHref: hrefs, onmetric: () => {} }],
		['radio buttons', { onmetric: () => {} }]
	])('is the row, as %s, with no Select and no measuring copy', (_, extra) => {
		const { body } = render(Timeline, { props: props({ own, ...extra }) });
		const head = headOf(body);
		expect(count(body, 'timeline-metric')).toBe(1);
		expect(body).not.toContain('<select');
		expect(body).not.toContain('timeline-picker-copy');
		for (const label of ['Gold', 'Kills', 'CS', 'Your gold', 'Your CS', 'Your level', 'Off']) {
			const item = new RegExp(`<(a|button)\\b[^>]*>${label}</\\1>`, 'g');
			expect([...head.matchAll(item)], label).toHaveLength(1);
		}
		// The row's links are the only links in the head.
		expect([...head.matchAll(/<a\b/g)]).toHaveLength('metricHref' in extra ? 7 : 0);
		if ('metricHref' in extra) {
			for (const m of ['gold', 'kills', 'cs', 'my-gold', 'my-cs', 'my-level', 'none']) {
				expect(head).toContain(`href="?metric=${m}"`);
			}
		}
	});
});

describe('the ruler by width', () => {
	const live = { start: 0, end: 2067, span: 2067 };

	it('renders exactly the labels for the assumed width, each with its own alignment', () => {
		const { body } = render(Timeline, { props: props({ window: live }) });
		const spans = [...body.matchAll(/<span class="ruler-label([^"]*)"[^>]*>\s*([^<]*?)\s*<\/span>/g)];
		const want = rulerLabels(live.span, ASSUMED_TRACK_WIDTH_PX);
		const klass = { start: 'translate-x-0', centre: '-translate-x-1/2', end: '-translate-x-full' };
		expect(spans).toHaveLength(want.length);
		spans.forEach((m, i) => {
			expect(m[2]).toBe(formatTime(want[i]!.t));
			expect(m[1]!.split(' ')).toContain(klass[want[i]!.align]);
			expect(m[1]).not.toContain('first:');
			expect(m[1]).not.toContain('last:');
		});
	});

	it('draws the minor ticks for the step the labels use', () => {
		const { body } = render(Timeline, { props: props({ window: live }) });
		expect(rulerLabelStep(2067, ASSUMED_TRACK_WIDTH_PX)).toBe(300);
		expect(body).toContain(`transparent ${((300 / 4 / 2067) * 100).toFixed(4)}%`);
	});
});

describe('glyphs near the ends', () => {
	const win = viewingWindow(0, 600, 600);
	const left = (body: string, i: number) =>
		[...body.matchAll(/class="marker-glyph[^"]*"[^>]*style="left:([^;]*);/g)][i]![1]!;

	for (const [name, extra] of [
		['buttons', { onseek: () => {} }],
		['marks', {}]
	] as const) {
		it(`are inset at both ends as ${name}`, () => {
			const { body } = render(Timeline, {
				props: props({
					markers: [
						{ kind: 'kill', videoTimeS: win.start },
						{ kind: 'death', videoTimeS: win.end }
					],
					...extra
				})
			});
			expect(count(body, 'marker-glyph')).toBeGreaterThanOrEqual(2);
			expect(left(body, 0)).toMatch(/^clamp\(calc\(var\(--spacing\) \* 3\), 0\.000%, calc\(100% - /);
			expect(left(body, 1)).toMatch(/^clamp\(.*, 100\.000%, /);
		});
	}

	it('leaves a glyph in the middle at exactly its own percent', () => {
		const { body } = render(Timeline, {
			props: props({ markers: [{ kind: 'kill', videoTimeS: 300 }], onseek: () => {} })
		});
		const mid = left(body, 0).match(/^clamp\([^,]*\), ([\d.]+)%,/)![1]!;
		expect(Number(mid)).toBeCloseTo(windowFraction(300, win) * 100, 3);
	});
});

describe('the marker lane', () => {
	const tagWith = (body: string, name: string) =>
		body.match(new RegExp(`<[^>]*class="${name}[ "][^>]*>`))![0];
	const classesOf = (body: string, name: string) =>
		tagWith(body, name).match(/class="([^"]*)"/)![1]!.split(' ');

	it.each([
		['markers', {}],
		['no markers', { markers: [] }],
		['no curve', { side: null }],
		['no length', { window: viewingWindow(0, null, 0) }]
	])('is 24 px at the top of a track that does not change height, with %s', (_, over) => {
		const { body } = render(Timeline, { props: props(over) });
		expect(classesOf(body, 'timeline-body')).toContain('h-28');
		for (const c of ['top-0', 'h-6', 'border-b', 'border-border/40']) {
			expect(classesOf(body, 'timeline-glyphs')).toContain(c);
		}
		expect(classesOf(body, 'timeline-ruler')).toContain('h-7');
	});

	it('has the graph below it, at the height it had', () => {
		const { body } = render(Timeline, { props: props() });
		const graph = classesOf(body, 'timeline-graph');
		expect(graph).toContain('top-6');
		expect(graph).toContain('h-[calc(100%-3.25rem)]');
	});

	it('has the playhead time in the ruler strip', () => {
		const { body } = render(Timeline, { props: props() });
		const time = classesOf(body, 'timeline-playhead-time');
		expect(time).toContain('bottom-1');
		expect(time).not.toContain('top-1');
	});

	for (const [name, extra] of [
		['buttons', { onseek: () => {} }],
		['marks', {}]
	] as const) {
		// Twelve markers at the start, so a two-digit count, three at the end and
		// one alone between them.
		const times = [...Array.from({ length: 12 }, (_, i) => i), 300, 598, 599, 600];
		const many = times.map((videoTimeS) => ({ kind: 'kill', videoTimeS }));
		const glyphs = () => {
			const { body } = render(Timeline, { props: props({ markers: many, ...extra }) });
			return [...body.matchAll(/<(button|span)[^>]*class="marker-glyph[\s\S]*?<\/\1>/g)].map(
				(m) => m[0]
			);
		};

		it(`gives each glyph the width and inset of its count, as ${name}`, () => {
			const drawn = glyphs();
			expect(drawn).toHaveLength(3);
			[12, 1, 3].forEach((n, i) => {
				const units = glyphUnits(n);
				const inset = `calc(var(--spacing) * ${units / 2 + GLYPH_EDGE})`;
				expect(drawn[i]).toContain(`style="left:clamp(${inset}, `);
				expect(drawn[i]).toContain(`calc(100% - ${inset})); width:calc(var(--spacing) * ${units});`);
			});
		});

		it(`puts the count after the icon, in flow, as ${name}`, () => {
			const [cluster, single] = glyphs();
			expect(cluster!.indexOf('glyph-badge')).toBeGreaterThan(cluster!.indexOf('<svg'));
			const badge = cluster!.match(/class="(glyph-badge[^"]*)"/)![1]!.split(' ');
			expect(badge).not.toContain('absolute');
			expect(single).not.toContain('glyph-badge');
		});
	}
});

describe('a window with no length', () => {
	const layer = createRawSnippet(() => ({ render: () => `<i class="layered"></i>` }));
	const gold: OwnSample[] = [
		{ videoTimeS: 0, gold: 500, cs: 0, level: 1 },
		{ videoTimeS: 600, gold: 9000, cs: 100, level: 12 }
	];

	for (const [name, window] of [
		['a span of 0', viewingWindow(0, null, 0)],
		['a negative span', { start: 0, end: -1, span: -1 }]
	] as const) {
		for (const [kind, extra] of [
			['with onseek', { onseek: () => {} }],
			['without onseek', {}]
		] as const) {
			it(`draws an empty track for ${name}, ${kind}`, () => {
				const { body } = render(Timeline, {
					props: props({ window, own: gold, layer, ...extra })
				});
				expect(body).not.toContain('marker-glyph');
				expect(body).not.toContain('glyph-badge');
				expect(body).not.toContain('timeline-graph');
				expect(body).not.toContain('role="slider"');
				expect(body).not.toContain('layered');
				expect(body).not.toContain('ruler-label');
				expect(body).toMatch(/timeline-body[^"]* h-28 /);
				expect(body).toMatch(/timeline-glyphs[^"]* h-6 /);
				expect(body).toContain('timeline-ruler');
				expect(body).toContain('timeline-playhead');
			});
		}
	}
});

describe("the tooltip's width", () => {
	const ROOT = join(import.meta.dirname, '../..');

	it('caps at the timeline width and wraps unbroken text with Tailwind utilities that compile', async () => {
		const { body } = render(Timeline, { props: props() });
		const classes = body.match(/class="([^"]*timeline-tooltip[^"]*)"/)![1]!.split(/\s+/);

		expect(classes).toContain('w-max');
		expect(classes).toContain('max-w-[min(--spacing(88),100%)]');
		expect(classes).toContain('whitespace-normal');
		expect(classes).toContain('wrap-anywhere');
		expect(classes).not.toContain('whitespace-nowrap');
		expect(classes).not.toContain('max-w-88');

		const compiler = await compile('@import "tailwindcss"; @import "ninja-design/theme.css";', {
			base: ROOT,
			onDependency: () => {}
		});
		const css = compiler.build(classes);
		expect(css).toContain('max-width: min(calc(var(--spacing) * 88), 100%)');
		expect(css).toContain('overflow-wrap: anywhere');
	});
});

describe('grouped cluster glyphs and accessible names', () => {
	const crowded: TimelineMarker[] = [
		{ kind: 'voidgrubs', videoTimeS: 505, ours: false },
		{ kind: 'dragon', videoTimeS: 510, ours: true },
		{ kind: 'voidgrubs', videoTimeS: 514, ours: false },
		{ kind: 'voidgrubs', videoTimeS: 523, ours: false }
	];

	for (const [name, extra] of [
		['button', { onseek: () => {} }],
		['plain mark', {}]
	] as const) {
		it(`draws the majority side colour and icon, total badge, and grouped aria-label as ${name}`, () => {
			const { body } = render(Timeline, { props: props({ markers: crowded, ...extra }) });
			expect(count(body, 'marker-glyph')).toBe(1);
			const glyph = body.match(/<(button|span)[^>]*class="marker-glyph[\s\S]*?<\/\1>/)![0];
			expect(glyph).toContain('--marker-tint:var(--color-team-red)');
			expect(glyph).toContain('lucide-bug');
			expect(glyph).toContain('>4<');
			expect(glyph).toContain('aria-label="Lost Voidgrubs ×3 at 8:25–8:43; Dragon at 8:30"');
		});
	}

	it('uses text-2 for an even cluster', () => {
		const even: TimelineMarker[] = [
			{ kind: 'turret', videoTimeS: 60, ours: true },
			{ kind: 'dragon', videoTimeS: 61, ours: false }
		];
		const { body } = render(Timeline, { props: props({ markers: even, onseek: () => {} }) });
		const glyph = body.match(/<button[^>]*class="marker-glyph[\s\S]*?<\/button>/)![0];
		expect(glyph).toContain('--marker-tint:var(--color-text-2)');
		expect(glyph).toContain('lucide-flame');
	});

	for (const [name, extra] of [
		['button', { onseek: () => {} }],
		['plain mark', {}]
	] as const) {
		it(`keeps an unknown-owner glyph text-2 and keeps side labels with video times in aria-label as ${name}`, () => {
			const unknownSide: TimelineMarker[] = [
				{ kind: 'dragon', videoTimeS: 505, ours: 'unknown', takenBy: 'blue' },
				{ kind: 'baron', videoTimeS: 510, ours: 'unknown', takenBy: 'red' }
			];
			const { body } = render(Timeline, { props: props({ markers: unknownSide, ...extra }) });
			const glyph = body.match(/<(button|span)[^>]*class="marker-glyph[\s\S]*?<\/\1>/)![0];
			expect(glyph).toContain('--marker-tint:var(--color-text-2)');
			expect(glyph).toContain('aria-label="Blue side: Dragon at 8:25; Red side: Baron at 8:30"');
		});
	}
});

describe('gold swing in the accessible name', () => {
	const swingMarkers: TimelineMarker[] = [{ kind: 'dragon', videoTimeS: 120 }];

	for (const [name, extra] of [
		['button', { onseek: () => {} }],
		['plain mark', {}]
	] as const) {
		it(`appends the signed gold swing to aria-label for a ${name}`, () => {
			const { body } = render(Timeline, {
				props: props({
					markers: swingMarkers,
					samples: [
						{ videoTimeS: 100, gold: 500, kills: null, cs: null },
						{ videoTimeS: 150, gold: 1700, kills: null, cs: null }
					],
					...extra
				})
			});
			const glyph = body.match(/<(button|span)[^>]*class="marker-glyph[\s\S]*?<\/\1>/)![0];
			expect(glyph).toContain('aria-label="Dragon at 2:00; gold swing +1.2k"');
		});

		it(`appends gold swing 0 when readings are equal for a ${name}`, () => {
			const { body } = render(Timeline, {
				props: props({
					markers: swingMarkers,
					samples: [
						{ videoTimeS: 100, gold: 1000, kills: null, cs: null },
						{ videoTimeS: 150, gold: 1000, kills: null, cs: null }
					],
					...extra
				})
			});
			const glyph = body.match(/<(button|span)[^>]*class="marker-glyph[\s\S]*?<\/\1>/)![0];
			expect(glyph).toContain('aria-label="Dragon at 2:00; gold swing 0"');
		});

		it(`leaves aria-label unchanged without gold swing when null for a ${name}`, () => {
			for (const over of [{ side: null }, { samples: [] }] as const) {
				const { body } = render(Timeline, {
					props: props({ markers: swingMarkers, ...over, ...extra })
				});
				const glyph = body.match(/<(button|span)[^>]*class="marker-glyph[\s\S]*?<\/\1>/)![0];
				expect(glyph).toContain('aria-label="Dragon at 2:00"');
				expect(glyph).not.toContain('gold swing');
			}
		});
	}
});

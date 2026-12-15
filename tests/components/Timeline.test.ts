import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Timeline from '../../src/lib/components/Timeline.svelte';
import type { AdvantageSample, Side, TimelineMarker } from '../../src/lib/timeline/types.js';
import { viewingWindow } from '../../src/lib/timeline/window.js';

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

	it('uses blue for our side when side is blue and red when it is red', () => {
		expect(render(Timeline, { props: props({ side: 'blue' }) }).body).toContain(
			'--tl-ours:var(--color-team-blue)'
		);
		expect(render(Timeline, { props: props({ side: 'red' }) }).body).toContain(
			'--tl-ours:var(--color-team-red)'
		);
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

import { describe, expect, it } from 'vitest';
import {
	downsample,
	graphView,
	MAX_RULER_LABELS,
	metricAt,
	RULER_STEPS,
	rulerStep,
	sideFromTeam
} from '../../src/lib/timeline/graph.js';
import type { MetricKey } from '../../src/lib/timeline/graph.js';
import type { AdvantageSample, Side } from '../../src/lib/timeline/types.js';
import { viewingWindow, windowFraction } from '../../src/lib/timeline/window.js';

describe('downsample', () => {
	it('leaves a series already short enough alone', () => {
		const points = [{ v: 1 }, { v: 2 }];
		expect(downsample(points, 10)).toBe(points);
	});

	it('buckets down to at most the target', () => {
		const points = Array.from({ length: 100 }, (_, i) => ({ v: i }));
		expect(downsample(points, 10)).toHaveLength(10);
	});

	it('keeps the largest magnitude in each bucket, not the largest value', () => {
		// The whole reason this is max-abs. A bucket holding a deep trough is a
		// bucket where the interesting number is negative, and plain max would
		// report the shallow positive beside it, turning a game you were losing
		// into a flat line.
		const points = [{ v: 1 }, { v: -50 }, { v: 2 }, { v: 3 }];
		expect(downsample(points, 2)).toEqual([{ v: -50 }, { v: 3 }]);
	});

	it('returns nothing for a target of zero or less', () => {
		expect(downsample([{ v: 1 }], 0)).toEqual([]);
		expect(downsample([{ v: 1 }], -1)).toEqual([]);
	});

	it('keeps the extremes of a signed series', () => {
		const points = Array.from({ length: 60 }, (_, i) => ({ v: Math.sin(i / 3) * 100 }));
		const out = downsample(points, 6);
		const peak = Math.max(...points.map((p) => Math.abs(p.v)));
		expect(Math.max(...out.map((p) => Math.abs(p.v)))).toBeCloseTo(peak);
	});
});

describe('rulerStep', () => {
	it('picks the coarsest step that stays under the label cap', () => {
		// 10 minutes at 15s steps would be 40 labels; 60s gives 10.
		expect(rulerStep(600)).toBe(60);
	});

	it('uses the finest step for a short window', () => {
		expect(rulerStep(60)).toBe(RULER_STEPS[0]);
	});

	it('never returns more labels than the cap, across realistic spans', () => {
		for (const span of [30, 120, 600, 1800, 3600, 7200]) {
			expect(span / rulerStep(span)).toBeLessThanOrEqual(MAX_RULER_LABELS);
		}
	});

	it('falls back to the coarsest step rather than returning nothing', () => {
		// A four-hour recording exceeds every candidate. Crowded ticks beat no
		// ticks, and `undefined` here would be a `NaN` gap in the CSS.
		const absurd = 60 * 60 * 24;
		expect(rulerStep(absurd)).toBe(RULER_STEPS[RULER_STEPS.length - 1]);
	});
});

// --- The advantage curve ---------------------------------------------------

const sample = (over: Partial<AdvantageSample> = {}): AdvantageSample => ({
	videoTimeS: 0,
	gold: null,
	kills: null,
	cs: null,
	...over
});

const win = viewingWindow(0, 100, 100);
const view = (
	samples: AdvantageSample[],
	metric: MetricKey = 'gold',
	side: Side | null = 'blue'
) => graphView(samples, metric, side, win, windowFraction);

describe('graphView', () => {
	it('says there is no data at all when there are no samples', () => {
		const v = view([]);
		expect(v.kind).toBe('noSamples');
		expect(v.picker).toBe('hidden');
	});

	it('refuses to draw a curve whose sign is unknowable', () => {
		// **The distinction that matters most.** A recording where we were never
		// matched to a side has samples but no side, so every diff's sign is
		// a guess. Drawing it would risk telling someone they were ahead in a game
		// they lost.
		const v = view([sample({ gold: 500, videoTimeS: 1 })], 'gold', null);
		expect(v.kind).toBe('noSide');
		expect(v.picker).toBe('disabled');
		expect(v.summary).toContain('Team side unknown');
		expect(v.summary).toBe('Team side unknown — diff unavailable');
	});

	it('hides the curve when the user chose to', () => {
		const v = view([sample({ gold: 1 })], 'none');
		expect(v.kind).toBe('noMetric');
		// The picker stays usable: this is a choice, not an absence.
		expect(v.picker).toBe('enabled');
		expect(v.summary).toBe('');
	});

	it('gives gold its own message, because its absence has its own cause', () => {
		// Gold comes from the post-game timeline, so a custom or practice game
		// never has one. "Not enough data to plot" would read as a bug.
		const rows = [sample({ videoTimeS: 1 }), sample({ videoTimeS: 2 })];
		expect(view(rows, 'gold').summary).toBe('No gold data for this recording');
		expect(view(rows, 'kills').summary).toBe('Not enough data to plot');
		expect(view(rows, 'cs').summary).toBe('Not enough data to plot');
	});

	it('needs two points to draw a line', () => {
		expect(view([sample({ gold: 1, videoTimeS: 1 })]).kind).toBe('tooSparse');
	});

	it('draws a curve and an area that closes on the baseline', () => {
		const v = view([
			sample({ gold: -1000, videoTimeS: 0 }),
			sample({ gold: 1000, videoTimeS: 100 })
		]);
		expect(v.kind).toBe('curve');
		if (v.kind !== 'curve') return;

		expect(v.line.startsWith('M')).toBe(true);
		// The area returns to y=50, the zero line, at both ends. Filling to the
		// bottom edge instead would lose the ahead/behind split that is the whole
		// point of the shape.
		expect(v.area.startsWith('M0.00 50')).toBe(true);
		expect(v.area.endsWith('50 Z')).toBe(true);
	});

	it('is symmetric about zero, not min-to-max', () => {
		// A min-to-max scale floats the zero crossing, so a game spent entirely
		// behind renders as a line through the middle and reads as "even".
		const behind = view([
			sample({ gold: -500, videoTimeS: 0 }),
			sample({ gold: -1000, videoTimeS: 100 })
		]);
		if (behind.kind !== 'curve') throw new Error('expected a curve');

		// Every y is below the baseline, because every value is negative.
		const ys = [...behind.line.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
		expect(ys.every((y) => y > 50)).toBe(true);
	});

	it('does not divide by zero on a perfectly even game', () => {
		const even = view([sample({ gold: 0, videoTimeS: 0 }), sample({ gold: 0, videoTimeS: 100 })]);
		if (even.kind !== 'curve') throw new Error('expected a curve');
		expect(even.line).not.toContain('NaN');
	});

	it("carries the metric's name, the end value and the side", () => {
		const v = view([sample({ gold: 3000, videoTimeS: 0 }), sample({ gold: 500, videoTimeS: 100 })]);
		if (v.kind !== 'curve') throw new Error('expected a curve');
		expect(v.summary).toContain('+500 at end');
		expect(v.label).toBe('Gold diff');
		expect(v.end).toBe('+500');
		expect(v.side).toBe('blue');
	});

	it("takes the end from the last value, not the last bucket's biggest swing", () => {
		// 1000 points down to 500 buckets: the last bucket holds -4000 and then
		// 100, and `downsample` keeps -4000.
		const samples = Array.from({ length: 1000 }, (_, i) =>
			sample({ gold: i === 998 ? -4000 : i === 999 ? 100 : 0, videoTimeS: i / 10 })
		);
		const v = view(samples);
		if (v.kind !== 'curve') throw new Error('expected a curve');
		expect(v.end).toBe('+100');
	});

	it('follows the side it is given', () => {
		const two = [sample({ gold: 1, videoTimeS: 0 }), sample({ gold: 2, videoTimeS: 100 })];
		const chaos = view(two, 'gold', 'red');
		if (chaos.kind !== 'curve') throw new Error('expected a curve');
		expect(chaos.side).toBe('red');
	});

	it('reads the kills and cs columns for their metrics', () => {
		const rows = [
			sample({ gold: 1, kills: 2, cs: 30, videoTimeS: 0 }),
			sample({ gold: 1, kills: 5, cs: 40, videoTimeS: 100 })
		];
		const kills = view(rows, 'kills');
		const cs = view(rows, 'cs');
		if (kills.kind !== 'curve' || cs.kind !== 'curve') throw new Error('expected curves');
		expect(kills.label).toBe('Kill diff');
		expect(kills.end).toBe('+5');
		expect(cs.label).toBe('CS diff');
		expect(cs.end).toBe('+40');
	});
});

describe('sideFromTeam', () => {
	it('maps ORDER, blue and 100 to blue', () => {
		expect(sideFromTeam('ORDER')).toBe('blue');
		expect(sideFromTeam('blue')).toBe('blue');
		expect(sideFromTeam(100)).toBe('blue');
	});

	it('maps CHAOS, red and 200 to red', () => {
		expect(sideFromTeam('CHAOS')).toBe('red');
		expect(sideFromTeam('red')).toBe('red');
		expect(sideFromTeam(200)).toBe('red');
	});

	it('refuses anything else, and does not case-fold or parse', () => {
		for (const team of [
			'Order',
			'order',
			'chaos',
			'100',
			'200',
			'BLUE',
			'NEUTRAL',
			'',
			300,
			0,
			null,
			undefined,
			{},
			[]
		]) {
			expect(sideFromTeam(team), String(team)).toBeNull();
		}
	});
});

describe('metricAt', () => {
	const samples = [
		sample({ gold: 100, videoTimeS: 10 }),
		sample({ gold: null, videoTimeS: 20 }),
		sample({ gold: 300, videoTimeS: 30 })
	];

	it('is null before the first sample', () => {
		expect(metricAt(samples, 'gold', 'blue', 5)).toBeNull();
	});

	it('is the last sample at or before the playhead', () => {
		expect(metricAt(samples, 'gold', 'blue', 10)).toBe(100);
		expect(metricAt(samples, 'gold', 'blue', 29)).toBe(100);
		expect(metricAt(samples, 'gold', 'blue', 30)).toBe(300);
	});

	it('skips a null metric between two values', () => {
		expect(metricAt(samples, 'gold', 'blue', 25)).toBe(100);
	});

	it('holds the last value past the end', () => {
		expect(metricAt(samples, 'gold', 'blue', 999)).toBe(300);
	});

	it('is null for no metric', () => {
		expect(metricAt(samples, 'none', 'blue', 25)).toBeNull();
	});

	it('is null when the side is unknown, as the curve is', () => {
		expect(metricAt(samples, 'gold', null, 25)).toBeNull();
	});

	it('reads the column the metric names', () => {
		const s = [sample({ gold: 1, kills: 2, cs: 3, videoTimeS: 0 })];
		expect(metricAt(s, 'gold', 'red', 1)).toBe(1);
		expect(metricAt(s, 'kills', 'red', 1)).toBe(2);
		expect(metricAt(s, 'cs', 'red', 1)).toBe(3);
		expect(metricAt(s, 'none', 'red', 1)).toBeNull();
	});
});

import { describe, expect, it } from 'vitest';
import {
	availableMetrics,
	defaultMetric,
	downsample,
	figureTint,
	GOLD_READING_MAX_GAP_S,
	goldSwing,
	graphView,
	isOwnMetric,
	isTeamMetric,
	MAX_RULER_LABELS,
	metricAt,
	RULER_LABEL_MIN_PX,
	RULER_STEPS,
	rulerLabels,
	rulerStep,
	sideFromTeam,
	valueText
} from '../../src/lib/timeline/graph.js';
import type { MetricKey } from '../../src/lib/timeline/graph.js';
import type { AdvantageSample, OwnSample, Side } from '../../src/lib/timeline/types.js';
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
) => graphView(samples, [], metric, side, win, windowFraction);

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
		expect(v.picker).toBe('shown');
		expect(v.disabled).toEqual(['gold', 'kills', 'cs']);
		expect(v.summary).toContain('Team side unknown');
		expect(v.summary).toBe('Team side unknown — diff unavailable');
	});

	it('hides the curve when the user chose to', () => {
		const v = view([sample({ gold: 1 })], 'none');
		expect(v.kind).toBe('noMetric');
		// The picker stays usable: this is a choice, not an absence.
		expect(v.picker).toBe('shown');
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

describe('goldSwing', () => {
	it('returns the difference between the readings either side of one event', () => {
		const samples = [
			sample({ videoTimeS: 60, gold: 200 }),
			sample({ videoTimeS: 120, gold: 1500 })
		];
		expect(goldSwing(samples, 'blue', [90])).toBe(1300);
	});

	it('accepts events out of order and ignores readings between them', () => {
		const samples = [
			sample({ videoTimeS: 60, gold: 100 }),
			sample({ videoTimeS: 120, gold: 400 }),
			sample({ videoTimeS: 180, gold: 900 })
		];
		expect(goldSwing(samples, 'blue', [150, 80, 110])).toBe(800);
	});

	it('uses the readings either side when an event lands exactly on a reading', () => {
		const samples = [
			sample({ videoTimeS: 60, gold: 100 }),
			sample({ videoTimeS: 120, gold: 400 }),
			sample({ videoTimeS: 180, gold: 950 })
		];
		expect(goldSwing(samples, 'blue', [120])).toBe(850);
	});

	it('skips null, NaN and infinite readings on each side', () => {
		const samples = [
			sample({ videoTimeS: 60, gold: 300 }),
			sample({ videoTimeS: 90, gold: null }),
			sample({ videoTimeS: 95, gold: NaN }),
			sample({ videoTimeS: 130, gold: Infinity }),
			sample({ videoTimeS: 140, gold: null }),
			sample({ videoTimeS: 150, gold: 1050 })
		];
		expect(goldSwing(samples, 'blue', [110])).toBe(750);
	});

	it('returns null when skipping a null reading pushes the next one past the gap limit', () => {
		const beforeTooFar = [
			sample({ videoTimeS: 10, gold: 100 }),
			sample({ videoTimeS: 90, gold: null }),
			sample({ videoTimeS: 150, gold: 500 })
		];
		expect(goldSwing(beforeTooFar, 'blue', [110])).toBeNull();

		const afterTooFar = [
			sample({ videoTimeS: 90, gold: 100 }),
			sample({ videoTimeS: 150, gold: null }),
			sample({ videoTimeS: 210, gold: 500 })
		];
		expect(goldSwing(afterTooFar, 'blue', [110])).toBeNull();
	});

	it('returns null when the swing cannot be known', () => {
		const samples = [
			sample({ videoTimeS: 60, gold: 100 }),
			sample({ videoTimeS: 120, gold: 400 })
		];
		expect(goldSwing(samples, null, [90])).toBeNull();
		expect(goldSwing(samples, 'blue', [])).toBeNull();
		expect(goldSwing([], 'blue', [90])).toBeNull();
		expect(goldSwing([sample({ videoTimeS: 120, gold: 400 })], 'blue', [90])).toBeNull();
		expect(goldSwing([sample({ videoTimeS: 60, gold: 100 })], 'blue', [90])).toBeNull();
		expect(
			goldSwing(
				[sample({ videoTimeS: 60, gold: null }), sample({ videoTimeS: 120, gold: null })],
				'blue',
				[90]
			)
		).toBeNull();
	});

	it('counts readings exactly 90 seconds away and rejects readings just over 90 seconds', () => {
		expect(GOLD_READING_MAX_GAP_S).toBe(90);
		expect(
			goldSwing(
				[sample({ videoTimeS: 10, gold: 100 }), sample({ videoTimeS: 150, gold: 400 })],
				'blue',
				[100]
			)
		).toBe(300);
		expect(
			goldSwing(
				[sample({ videoTimeS: 10, gold: 100 }), sample({ videoTimeS: 150, gold: 400 })],
				'blue',
				[100.5]
			)
		).toBeNull();

		expect(
			goldSwing(
				[sample({ videoTimeS: 60, gold: 100 }), sample({ videoTimeS: 190, gold: 400 })],
				'blue',
				[100]
			)
		).toBe(300);
		expect(
			goldSwing(
				[sample({ videoTimeS: 60, gold: 100 }), sample({ videoTimeS: 190.5, gold: 400 })],
				'blue',
				[100]
			)
		).toBeNull();
	});

	it('returns 0 rather than null when both readings are known and equal', () => {
		const samples = [
			sample({ videoTimeS: 60, gold: 500 }),
			sample({ videoTimeS: 120, gold: 500 })
		];
		expect(goldSwing(samples, 'blue', [90])).toBe(0);
	});

	it('returns a negative swing without flipping by side', () => {
		const samples = [
			sample({ videoTimeS: 60, gold: 800 }),
			sample({ videoTimeS: 120, gold: -250 })
		];
		expect(goldSwing(samples, 'blue', [90])).toBe(-1050);
		expect(goldSwing(samples, 'red', [90])).toBe(-1050);
	});
});

// --- Your own stats --------------------------------------------------------

const mine = (over: Partial<OwnSample> = {}): OwnSample => ({
	videoTimeS: 0,
	gold: null,
	cs: null,
	level: null,
	...over
});

const ownRows: OwnSample[] = [
	mine({ videoTimeS: 0, gold: 500, cs: 0, level: 1 }),
	mine({ videoTimeS: 50, gold: 6000, cs: 90, level: 6 }),
	mine({ videoTimeS: 100, gold: 12345, cs: 180, level: 11 })
];
const ownView = (
	own: OwnSample[],
	metric: MetricKey,
	side: Side | null = 'blue',
	samples: AdvantageSample[] = []
) => graphView(samples, own, metric, side, win, windowFraction);

describe('isTeamMetric and isOwnMetric', () => {
	it('tell the two kinds apart', () => {
		expect(['gold', 'kills', 'cs'].every((m) => isTeamMetric(m as MetricKey))).toBe(true);
		expect(['my-gold', 'my-cs', 'my-level'].every((m) => isOwnMetric(m as MetricKey))).toBe(true);
		expect(isTeamMetric('none')).toBe(false);
		expect(isOwnMetric('none')).toBe(false);
		expect(isOwnMetric('gold')).toBe(false);
	});
});

describe('availableMetrics', () => {
	const some = [sample({ videoTimeS: 1 })];

	it('is empty with nothing', () => {
		expect(availableMetrics([], [])).toEqual([]);
	});

	it('offers the three team metrics when there are samples', () => {
		expect(availableMetrics(some, [])).toEqual(['gold', 'kills', 'cs']);
	});

	it('offers an own metric only with two finite values', () => {
		expect(availableMetrics([], [mine({ gold: 1 })])).toEqual([]);
		expect(availableMetrics([], [mine({ gold: 1 }), mine({ gold: 2, videoTimeS: 1 })])).toEqual([
			'my-gold'
		]);
	});

	it('does not count null, NaN or infinite values', () => {
		const own = [
			mine({ gold: null, cs: NaN, level: 1 }),
			mine({ gold: 5, cs: Infinity, level: Infinity, videoTimeS: 1 }),
			mine({ gold: null, cs: 3, level: NaN, videoTimeS: 2 })
		];
		expect(availableMetrics([], own)).toEqual([]);
	});

	it('lists team metrics, then own ones in order', () => {
		expect(availableMetrics(some, ownRows)).toEqual([
			'gold',
			'kills',
			'cs',
			'my-gold',
			'my-cs',
			'my-level'
		]);
	});
});

describe('defaultMetric', () => {
	const gold = [sample({ gold: 1, videoTimeS: 0 }), sample({ gold: 2, videoTimeS: 1 })];

	it('is gold with a side and two gold values', () => {
		expect(defaultMetric(gold, ownRows, 'blue')).toBe('gold');
	});

	it('is the first own metric when gold cannot be read', () => {
		expect(defaultMetric(gold, ownRows, null)).toBe('my-gold');
		expect(defaultMetric([sample({ gold: 1 })], [ownRows[0]!, ownRows[1]!], 'red')).toBe('my-gold');
		const csOnly = ownRows.map((o) => mine({ videoTimeS: o.videoTimeS, cs: o.cs }));
		expect(defaultMetric([], csOnly, 'blue')).toBe('my-cs');
	});

	it('is gold when there are samples, so the message shows', () => {
		expect(defaultMetric(gold, [], null)).toBe('gold');
		expect(defaultMetric([sample()], [], 'blue')).toBe('gold');
	});

	it('is none with nothing', () => {
		expect(defaultMetric([], [], 'blue')).toBe('none');
	});
});

describe('graphView for own metrics', () => {
	it.each([
		['my-gold', 'Your gold'],
		['my-cs', 'Your CS'],
		['my-level', 'Your level']
	] as const)('draws %s on a 0-to-max scale', (metric, label) => {
		const v = ownView(ownRows, metric);
		if (v.kind !== 'curve') throw new Error(v.kind);
		expect(v.label).toBe(label);
		expect(v.mirrored).toBe(false);
		expect(v.area).toMatch(/^M[\d.]+ 100 /);
		expect(v.area).toMatch(/ 100 Z$/);
		const ys = [...v.line.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
		expect(ys.every((y) => y >= 10 && y <= 100)).toBe(true);
		expect(Math.min(...ys)).toBe(10);
		expect(ys[ys.length - 1]).toBe(10);
	});

	it('works with no side', () => {
		const v = ownView(ownRows, 'my-gold', null);
		if (v.kind !== 'curve') throw new Error(v.kind);
		expect(v.side).toBeNull();
		expect(v.disabled).toEqual(['gold', 'kills', 'cs']);
	});

	it('summarises with a grouped number', () => {
		const v = ownView(ownRows, 'my-gold');
		expect(v.summary).toBe('Your gold · 12,345 at end');
		if (v.kind === 'curve') expect(v.end).toBe('12,345');
	});

	it('keeps a team metric on its side, mirrored', () => {
		const v = view([sample({ gold: 1 }), sample({ gold: 2, videoTimeS: 1 })]);
		if (v.kind !== 'curve') throw new Error(v.kind);
		expect(v.mirrored).toBe(true);
		expect(v.disabled).toEqual([]);
	});

	it('still refuses a team metric with no side, even beside own data', () => {
		const v = ownView(ownRows, 'gold', null, [sample({ gold: 1 })]);
		expect(v.kind).toBe('noSide');
		expect(v.disabled).toEqual(['gold', 'kills', 'cs']);
	});

	it('keeps none with no side as noSide when nothing own is on offer', () => {
		expect(ownView([], 'none', null, [sample({ gold: 1 })]).kind).toBe('noSide');
		expect(ownView(ownRows, 'none', null, [sample({ gold: 1 })]).kind).toBe('noMetric');
	});

	it('is noSamples only when samples and own are both empty', () => {
		expect(ownView([], 'my-gold').kind).toBe('noSamples');
		// One own value offers nothing, so with no samples either there is no data.
		expect(ownView([mine({ gold: 1 })], 'my-gold').kind).toBe('noSamples');
		expect(ownView(ownRows, 'my-gold').kind).toBe('curve');
	});

	it('is tooSparse with its own message', () => {
		const one = [mine({ gold: 1, cs: 1, level: 1 })];
		expect(ownView(one, 'my-gold', 'blue', [sample()])).toMatchObject({
			kind: 'tooSparse',
			summary: 'No gold data for this recording'
		});
		expect(ownView(one, 'my-cs', 'blue', [sample()]).summary).toBe('Not enough data to plot');
		expect(ownView(one, 'my-level', 'blue', [sample()]).summary).toBe('Not enough data to plot');
	});

	it('draws a flat zero series along the bottom', () => {
		const zeros = [mine({ gold: 0 }), mine({ gold: 0, videoTimeS: 10 })];
		const v = ownView(zeros, 'my-gold');
		if (v.kind !== 'curve') throw new Error(v.kind);
		expect(v.line).toContain(' 100.00');
	});
});

describe('valueText', () => {
	const team = [
		sample({ videoTimeS: 10, gold: 1234, kills: 2, cs: -3 }),
		sample({ videoTimeS: 20, gold: null, kills: null, cs: null })
	];
	const text = (t: number, m: MetricKey, side: Side | null = 'blue', origin?: number) =>
		valueText(t, team, ownRows, m, side, origin);

	it('names the team metrics with their own format', () => {
		expect(text(15, 'gold')).toBe('0:15, gold +1.2k');
		expect(text(15, 'kills')).toBe('0:15, kills +2');
		expect(text(15, 'cs')).toBe('0:15, CS -3');
	});

	it('names the own metrics', () => {
		expect(text(100, 'my-gold')).toBe('1:40, 12,345 gold');
		expect(text(60, 'my-cs')).toBe('1:00, 90 CS');
		expect(text(100, 'my-level')).toBe('1:40, level 11');
	});

	it('is just the time for none, before the first value, or with no side for a team metric', () => {
		expect(text(15, 'none')).toBe('0:15');
		expect(text(5, 'gold')).toBe('0:05');
		expect(text(15, 'gold', null)).toBe('0:15');
		expect(valueText(5, team, [mine({ videoTimeS: 10, gold: 1 })], 'my-gold', null)).toBe('0:05');
		expect(text(15, 'my-gold', null)).toBe('0:15, 500 gold');
	});

	it('takes the last finite value at or before the time', () => {
		expect(text(25, 'gold')).toBe('0:25, gold +1.2k');
		const nan = [mine({ gold: 7 }), mine({ videoTimeS: 5, gold: NaN })];
		expect(valueText(9, [], nan, 'my-gold', null)).toBe('0:09, 7 gold');
	});

	it('measures the time from the origin, as the playhead label does', () => {
		expect(text(210, 'my-gold', 'blue', 90)).toBe('2:00, 12,345 gold');
		expect(text(30, 'none', 'blue', 90)).toBe('0:00');
	});
});

describe('rulerLabels', () => {
	const px = (a: number, b: number, span: number, width: number) => ((b - a) / span) * width;

	it('keeps labels apart, starts at zero and stays inside the span', () => {
		for (const minutes of [10, 20, 34.45, 60]) {
			for (const width of [278, 640, 1000]) {
				const span = minutes * 60;
				const labels = rulerLabels(span, width);
				expect(labels[0]).toEqual({ t: 0, align: 'start' });
				for (const l of labels) {
					expect(l.t).toBeGreaterThanOrEqual(0);
					expect(l.t).toBeLessThanOrEqual(span);
				}
				// Where no step fits (the coarsest, 900 s, is still crowded) the
				// coarsest is kept, so the spacing property holds only where one does.
				if (span / 900 <= Math.floor(width / RULER_LABEL_MIN_PX)) {
					for (let i = 1; i < labels.length; i++) {
						expect(
							px(labels[i - 1]!.t, labels[i]!.t, span, width)
						).toBeGreaterThanOrEqual(RULER_LABEL_MIN_PX);
					}
				}
			}
		}
	});

	it('falls back to the coarsest step and drops the tick before the end', () => {
		// 3600 s at 278 px: cap 3, no step fits, so 900 s. 2700 is 69.5 px from
		// the end tick and is dropped.
		expect(rulerLabels(3600, 278)).toEqual([
			{ t: 0, align: 'start' },
			{ t: 900, align: 'centre' },
			{ t: 1800, align: 'centre' },
			{ t: 3600, align: 'end' }
		]);
	});

	it('lays out the live game at phone width', () => {
		expect(rulerLabels(2067, 278)).toEqual([
			{ t: 0, align: 'start' },
			{ t: 900, align: 'centre' },
			{ t: 1800, align: 'end' }
		]);
	});

	it('pins a tick that lands on the end', () => {
		const labels = rulerLabels(1800, 640);
		expect(labels[labels.length - 1]).toEqual({ t: 1800, align: 'end' });
		expect(labels.map((l) => l.t)).toContain(1500);
	});

	it('pins a tick within half the minimum gap of the end, and not one outside', () => {
		// 1800 s is 39.7 px from the end of 2100 s at 278 px, and 40.8 px from 2110 s.
		expect(rulerLabels(2100, 278).at(-1)).toEqual({ t: 1800, align: 'end' });
		expect(rulerLabels(2110, 278).at(-1)).toEqual({ t: 1800, align: 'centre' });
	});

	it('drops the tick before an end tick that is too close', () => {
		// 14400 s at 278 px: 13500 is 17 px from 14400.
		const labels = rulerLabels(14400, 278);
		expect(labels.at(-1)).toEqual({ t: 14400, align: 'end' });
		expect(labels.map((l) => l.t)).not.toContain(13500);
		expect(labels.map((l) => l.t)).toContain(12600);
	});

	it('keeps the start label when it is the only one before a close end label', () => {
		// 30 s at 100 px: cap 1, step 30; 0 and 30 are 100 px apart, so make it
		// closer: 30 s at 60 px puts them 60 px apart.
		expect(rulerLabels(30, 60)).toEqual([{ t: 0, align: 'start' }]);
	});

	it('gives [] for a span or a width that is not a positive finite number', () => {
		// Chosen over a fallback width: the component never passes 0, as it falls
		// back to ASSUMED_TRACK_WIDTH_PX itself.
		for (const span of [0, -10, NaN, Infinity]) expect(rulerLabels(span, 278)).toEqual([]);
		for (const width of [0, -1, NaN, Infinity]) expect(rulerLabels(600, width)).toEqual([]);
	});

	it('keeps the coarsest step for a four-hour span', () => {
		const labels = rulerLabels(14400, 278);
		expect(labels.length).toBeLessThanOrEqual(Math.ceil(14400 / 900) + 1);
		for (let i = 1; i < labels.length - 1; i++) {
			expect(labels[i]!.t - labels[i - 1]!.t).toBe(900);
		}
	});
});

describe('figureTint', () => {
	it('is blue ahead, red behind and neutral at zero or with no value', () => {
		expect(figureTint(1)).toBe('team-blue');
		expect(figureTint(-1)).toBe('team-red');
		expect(figureTint(0)).toBe('text-2');
		expect(figureTint(null)).toBe('text-2');
	});
});

import { describe, expect, it } from 'vitest';
import {
	NO_DATA_MESSAGE,
	NO_GOLD_MESSAGE,
	NO_SIDE_MESSAGE,
	REACH,
	availableMetrics,
	TARGET_POINTS,
	clampTime,
	defaultMetric,
	downsample,
	formatSigned,
	formatSignedGold,
	graphView,
	timeAtX,
	valueAt,
	valueText
} from './graph.ts';
import type { AdvantagePoint, GraphView, OwnPoint } from './graph.ts';

const pt = (videoTimeS: number, gold: number | null, kills: number | null = null, cs: number | null = null): AdvantagePoint => ({
	videoTimeS,
	gold,
	kills,
	cs
});
const vp = (videoTimeS: number, value: number) => ({ videoTimeS, value });

/** The y numbers of a path, in order. */
const ys = (path: string): number[] =>
	[...path.matchAll(/[ML] ([\d.]+),([\d.]+)/g)].map((m) => Number(m[2]));
const xs = (path: string): number[] =>
	[...path.matchAll(/[ML] ([\d.]+),([\d.]+)/g)].map((m) => Number(m[1]));

function curve(view: GraphView) {
	if (view.state !== 'curve') throw new Error(`state was ${view.state}`);
	return view;
}

describe('downsample', () => {
	it('keeps the largest magnitude of a bucket: +3 and -5 keep -5', () => {
		expect(downsample([vp(0, 3), vp(1, -5)], 1)).toEqual([vp(1, -5)]);
	});
	it('keeps a trough, which the largest value would drop', () => {
		const out = downsample([vp(0, 1), vp(1, -9), vp(2, 2), vp(3, 4)], 2);
		expect(out).toEqual([vp(1, -9), vp(3, 4)]);
	});
	it('a target of 0 is empty', () => {
		expect(downsample([vp(0, 1)], 0)).toEqual([]);
	});
	it('input that is already short is returned as it is', () => {
		const input = [vp(0, 1), vp(1, 2), vp(2, 3)];
		expect(downsample(input, 3)).toEqual(input);
		expect(downsample(input, 10)).toEqual(input);
	});
	it('gives at most the target, in time order, one from each bucket', () => {
		const input = Array.from({ length: 1234 }, (_, i) => vp(i, (i * 7) % 101));
		const out = downsample(input, 500);
		expect(out).toHaveLength(500);
		expect(out.map((p) => p.videoTimeS)).toEqual([...out.map((p) => p.videoTimeS)].sort((a, b) => a - b));
	});
});

describe('formatters', () => {
	it.each([
		[0, '0'],
		[3, '+3'],
		[-5, '−5'],
		[-850, '−850'],
		[0.4, '0'],
		[-0.4, '0']
	])('formatSigned(%s) is %s', (n, text) => {
		expect(formatSigned(n)).toBe(text);
	});
	it.each([
		[1200, '+1.2k'],
		[-3400, '−3.4k'],
		[-850, '−850'],
		[850, '+850'],
		[0, '0'],
		[1000, '+1k'],
		[999.6, '+1k'],
		[12_345, '+12.3k']
	])('formatSignedGold(%s) is %s', (n, text) => {
		expect(formatSignedGold(n)).toBe(text);
	});
});

describe('graphView states', () => {
	it('no samples: nothing', () => {
		expect(graphView([], [], 'ORDER', 'gold', 100)).toEqual({ state: 'noSamples' });
		expect(graphView([], [], null, 'gold', 100)).toEqual({ state: 'noSamples' });
	});
	it('no side: the message and no path, whatever the data', () => {
		const view = graphView([pt(0, 1), pt(10, 2)], [], null, 'gold', 100);
		expect(view).toEqual({ state: 'noSide', message: NO_SIDE_MESSAGE });
		expect(NO_SIDE_MESSAGE).toBe('Team side unknown, diff unavailable');
	});
	it('hidden', () => {
		expect(graphView([pt(0, 1), pt(10, 2)], [], 'ORDER', 'hide', 100)).toEqual({ state: 'noMetric' });
	});
	it('too sparse: one value is not a curve, and the message depends on the metric', () => {
		const points = [pt(0, 5, 1, 2), pt(10, null, null, null)];
		expect(graphView(points, [], 'ORDER', 'gold', 100)).toEqual({
			state: 'tooSparse',
			message: 'No gold data for this recording'
		});
		expect(graphView(points, [], 'ORDER', 'kills', 100)).toEqual({
			state: 'tooSparse',
			message: 'Not enough data to plot'
		});
		expect(graphView(points, [], 'ORDER', 'cs', 100)).toEqual({
			state: 'tooSparse',
			message: NO_DATA_MESSAGE
		});
		expect(NO_GOLD_MESSAGE).toBe('No gold data for this recording');
	});
	it('a curve with a summary', () => {
		const view = curve(graphView([pt(0, 0), pt(50, -3400), pt(100, 1200)], [], 'ORDER', 'gold', 100));
		expect(view.summary).toBe('Gold diff · +1.2k at end · peak −3.4k');
		const kills = curve(
			graphView([pt(0, 0, 0, 0), pt(50, 0, -3, 5), pt(100, 0, 2, -1)], [], 'CHAOS', 'kills', 100)
		);
		expect(kills.summary).toBe('Kill diff · +2 at end · peak −3');
		const cs = curve(graphView([pt(0, 0, 0, 0), pt(100, 0, 0, 7)], [], 'CHAOS', 'cs', 100));
		expect(cs.summary).toBe('CS diff · +7 at end · peak +7');
	});
});

describe('the scale', () => {
	it('a game entirely behind is entirely below the middle line', () => {
		const view = curve(graphView([pt(0, -10), pt(50, -100), pt(100, -40)], [], 'ORDER', 'gold', 100));
		expect(ys(view.line).every((y) => y >= 50)).toBe(true);
		expect(Math.max(...ys(view.line))).toBe(50 + REACH);
	});
	it('a game entirely ahead is above it, the peak reaching 5', () => {
		const view = curve(graphView([pt(0, 10), pt(50, 100), pt(100, 40)], [], 'ORDER', 'gold', 100));
		expect(ys(view.line).every((y) => y <= 50)).toBe(true);
		expect(Math.min(...ys(view.line))).toBe(5);
	});
	it('ahead by 100 then behind by 100 crosses the middle, symmetrically', () => {
		const view = curve(graphView([pt(0, 100), pt(100, -100)], [], 'ORDER', 'gold', 100));
		expect(ys(view.line)).toEqual([5, 95]);
	});
	it('a flat game sits on the middle line', () => {
		const view = curve(graphView([pt(0, 0), pt(100, 0)], [], 'ORDER', 'gold', 100));
		expect(ys(view.line)).toEqual([50, 50]);
	});
	it('x is video time over the duration, 0 to 1000', () => {
		const view = curve(graphView([pt(0, 1), pt(25, 2), pt(100, 3)], [], 'ORDER', 'gold', 100));
		expect(xs(view.line)).toEqual([0, 250, 1000]);
	});
	it('a zero or unknown duration puts everything at x 0 rather than NaN', () => {
		const view = curve(graphView([pt(0, 1), pt(25, 2)], [], 'ORDER', 'gold', 0));
		expect(view.line).not.toContain('NaN');
	});
	it('the area starts and ends on the zero line and closes', () => {
		const view = curve(graphView([pt(10, 5), pt(50, -20), pt(90, 7)], [], 'ORDER', 'gold', 100));
		const all = ys(view.area);
		expect(all[0]).toBe(50);
		expect(all.at(-1)).toBe(50);
		expect(view.area.endsWith('Z')).toBe(true);
		expect(view.area.startsWith('M 100,50')).toBe(true);
		expect(view.line.includes('Z')).toBe(false);
	});
	it('a long game is downsampled to the target and keeps its deepest trough', () => {
		const points = Array.from({ length: 5000 }, (_, i) => pt(i, i === 2501 ? -900 : 10));
		const view = curve(graphView(points, [], 'ORDER', 'gold', 4999));
		expect(ys(view.line).length).toBeLessThanOrEqual(TARGET_POINTS);
		expect(Math.max(...ys(view.line))).toBe(95);
	});
});

const own = (videoTimeS: number, gold: number | null, cs: number | null = null, level: number | null = null): OwnPoint => ({
	videoTimeS,
	gold,
	cs,
	level
});

describe('defaultMetric', () => {
	it('is gold when the side is known and two gold points exist', () => {
		expect(defaultMetric([pt(0, 5), pt(1, 6)], [], 'ORDER')).toBe('gold');
		expect(defaultMetric([pt(0, 5), pt(1, 6)], [own(0, 1), own(5, 2)], 'CHAOS')).toBe('gold');
	});
	it('is the first own metric with data when there is no gold difference', () => {
		const mine = [own(0, null, 1), own(5, null, 2, 3), own(9, null, null, 4)];
		expect(defaultMetric([], mine, 'ORDER')).toBe('my-cs');
		expect(defaultMetric([pt(0, null, 1), pt(1, null, 2)], mine, null)).toBe('my-cs');
		expect(defaultMetric([pt(0, 5), pt(1, 6)], mine, null)).toBe('my-cs');
		expect(defaultMetric([], [own(0, 1), own(1, 2)], null)).toBe('my-gold');
	});
	it('is gold with team points and nothing better, so the message shows; else hide', () => {
		expect(defaultMetric([pt(0, null, 1)], [], 'ORDER')).toBe('gold');
		expect(defaultMetric([pt(0, null)], [], null)).toBe('gold');
		expect(defaultMetric([], [], 'ORDER')).toBe('hide');
		expect(defaultMetric([], [own(0, 1)], 'ORDER')).toBe('hide');
	});
});

describe('availableMetrics', () => {
	it('lists the team metrics, then each own metric with two finite values', () => {
		const mine = [own(0, 1, null, 1), own(5, 2, 4, null), own(9, null, 6, Number.NaN)];
		expect(availableMetrics([pt(0, 1)], mine)).toEqual(['gold', 'kills', 'cs', 'my-gold', 'my-cs']);
		expect(availableMetrics([], mine)).toEqual(['my-gold', 'my-cs']);
		expect(availableMetrics([], [own(0, 1)])).toEqual([]);
		expect(availableMetrics([], [])).toEqual([]);
	});
});

describe('own metrics', () => {
	const mine = [own(0, 500, 0, 1), own(50, 1500, 20, 5), own(100, 2450, 87, 11)];
	it('draw one line on a 0 to max scale, not mirrored, closing on the bottom', () => {
		const view = curve(graphView([], mine, null, 'my-gold', 100));
		expect(view.mirrored).toBe(false);
		expect(ys(view.line)).toEqual([100 - (500 / 2450) * 90, 100 - (1500 / 2450) * 90, 10].map((y) => Math.round(y * 100) / 100));
		expect(xs(view.line)).toEqual([0, 500, 1000]);
		expect(ys(view.area)[0]).toBe(100);
		expect(ys(view.area).at(-1)).toBe(100);
		expect(view.area.endsWith('Z')).toBe(true);
	});
	it('have a summary with the last value', () => {
		expect(curve(graphView([], mine, null, 'my-gold', 100)).summary).toBe('Your gold · 2,450 at end');
		expect(curve(graphView([], mine, null, 'my-cs', 100)).summary).toBe('Your CS · 87 at end');
		expect(curve(graphView([], mine, null, 'my-level', 100)).summary).toBe('Your level · 11 at end');
	});
	it('need no side, and a team metric on the same data says the side is unknown', () => {
		expect(graphView([pt(0, 1), pt(5, 2)], mine, null, 'gold', 100)).toEqual({ state: 'noSide', message: NO_SIDE_MESSAGE });
		expect(graphView([pt(0, null), pt(5, null)], mine, 'ORDER', 'my-cs', 100).state).toBe('curve');
		expect(graphView([pt(0, null), pt(5, null)], mine, null, 'my-cs', 100).state).toBe('curve');
	});
	it('are not a curve with one value, and team curves are mirrored', () => {
		expect(graphView([pt(0, null)], [own(0, 1), own(5, null)], null, 'my-gold', 100)).toEqual({ state: 'tooSparse', message: NO_GOLD_MESSAGE });
		expect(graphView([pt(0, null)], [own(0, null, 1), own(5, null)], null, 'my-cs', 100)).toEqual({ state: 'tooSparse', message: NO_DATA_MESSAGE });
		expect(curve(graphView([pt(0, 1), pt(5, 2)], [], 'ORDER', 'gold', 100)).mirrored).toBe(true);
	});
	it('are noSamples with neither team points nor own data, and hidden when hidden', () => {
		expect(graphView([], [own(0, 1)], null, 'hide', 100)).toEqual({ state: 'noSamples' });
		expect(graphView([], mine, null, 'hide', 100)).toEqual({ state: 'noMetric' });
	});
	it('read like 12:34, 2,450 gold', () => {
		expect(valueText(100, [], mine, 'my-gold')).toBe('1:40, 2,450 gold');
		expect(valueText(60, [], mine, 'my-cs')).toBe('1:00, 20 CS');
		expect(valueText(100, [], mine, 'my-level')).toBe('1:40, Level 11');
		expect(valueText(100, [], [own(200, 5, 5, 5)], 'my-cs')).toBe('1:40');
	});
});

describe('timeAtX', () => {
	it('maps the pointer through the box, with its left edge', () => {
		expect(timeAtX(116, 16, 400, 1000)).toBe(250);
	});
	it('clamps left and right of the box', () => {
		expect(timeAtX(0, 16, 400, 1000)).toBe(0);
		expect(timeAtX(900, 16, 400, 1000)).toBe(1000);
	});
	it('is null for a box with no width or anything not finite', () => {
		expect(timeAtX(10, 0, 0, 100)).toBeNull();
		expect(timeAtX(10, 0, -5, 100)).toBeNull();
		expect(timeAtX(10, 0, Number.NaN, 100)).toBeNull();
		expect(timeAtX(Number.NaN, 0, 10, 100)).toBeNull();
		expect(timeAtX(10, 0, 10, Number.NaN)).toBeNull();
	});
});

describe('clampTime', () => {
	it('keeps a time inside 0..duration', () => {
		expect(clampTime(5, 10)).toBe(5);
		expect(clampTime(1900, 1896.4)).toBe(1896.4);
		expect(clampTime(-1, 10)).toBe(0);
		expect(clampTime(Number.NaN, 10)).toBe(0);
	});
});

describe('valueAt and valueText', () => {
	const points = [pt(0, 0, 1), pt(10, 1200, null), pt(20, null, 3)];
	it('is the last non-null value at or before t', () => {
		expect(valueAt(points, 'gold', 15)).toBe(1200);
		expect(valueAt(points, 'gold', 25)).toBe(1200);
		expect(valueAt(points, 'kills', 15)).toBe(1);
		expect(valueAt(points, 'kills', 20)).toBe(3);
		expect(valueAt(points, 'gold', 10)).toBe(1200);
	});
	it('is null when there is none yet', () => {
		expect(valueAt([pt(10, 5)], 'gold', 5)).toBeNull();
		expect(valueAt([pt(0, null, 1)], 'gold', 5)).toBeNull();
	});
	it('reads like 12:34, gold +1.2k', () => {
		expect(valueText(754, [pt(0, 0), pt(700, 1200)], [], 'gold')).toBe('12:34, gold +1.2k');
		expect(valueText(754, [pt(0, 0, 0, -3)], [], 'cs')).toBe('12:34, CS −3');
		expect(valueText(5, [pt(0, 0, -2)], [], 'kills')).toBe('0:05, kills −2');
	});
	it('is the time alone with no value yet, or when hidden', () => {
		expect(valueText(5, [pt(10, 5)], [], 'gold')).toBe('0:05');
		expect(valueText(5, [pt(0, 5)], [], 'hide')).toBe('0:05');
	});
});

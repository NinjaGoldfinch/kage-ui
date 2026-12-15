// The advantage graph's pure logic. No server imports: the player page runs this in the
// browser.
//
// Ported from NinjaGoldfinch/kage-recorder at 072b2c6, src/lib/timeline/graph.ts:
// `downsample` (largest magnitude per bucket, not the largest value, which would drop every
// trough), the five-state `graphView`, the scale symmetric about zero, the messages and
// `formatSigned` / `formatSignedGold`. Not ported: anything of the recorder's own
// timeline (rail, strip) that this page does not have. The helpers below the formatters
// (`availableMetrics`, `defaultMetric`, `timeAtX`, `clampTime`, `valueAt`, `valueText`) are
// this page's own, as are the own metrics: the player's own fine samples, one line each.

import { formatLength } from './vod-format.ts';

export type TeamMetric = 'gold' | 'kills' | 'cs';
/** The recorder's own fine samples: one line, not a difference. */
export type OwnMetric = 'my-gold' | 'my-cs' | 'my-level';
export type Metric = TeamMetric | OwnMetric;
export type Choice = Metric | 'hide';
export type Side = 'ORDER' | 'CHAOS';

/** One team-difference point: positive means our side is ahead. */
export interface AdvantagePoint {
	videoTimeS: number;
	gold: number | null;
	kills: number | null;
	cs: number | null;
}

/** One cleaned sample of the player's own numbers; null when the recorder had none. */
export interface OwnPoint {
	videoTimeS: number;
	gold: number | null;
	cs: number | null;
	level: number | null;
}

export interface ValuePoint {
	videoTimeS: number;
	value: number;
}

export const VIEW_WIDTH = 1000;
export const VIEW_HEIGHT = 100;
/** The zero line's y: always in the middle. */
export const HALF_HEIGHT = 50;
/** How far the largest absolute value reaches from the zero line, in viewBox units. */
export const REACH = 45;
export const TARGET_POINTS = 500;

export const NO_SIDE_MESSAGE = 'Team side unknown, diff unavailable';
export const NO_GOLD_MESSAGE = 'No gold data for this recording';
export const NO_DATA_MESSAGE = 'Not enough data to plot';

export const TEAM_METRICS: readonly TeamMetric[] = ['gold', 'kills', 'cs'];
export const OWN_METRICS: readonly OwnMetric[] = ['my-gold', 'my-cs', 'my-level'];
export const isTeamMetric = (m: Choice): m is TeamMetric =>
	m === 'gold' || m === 'kills' || m === 'cs';
export const isOwnMetric = (m: Choice): m is OwnMetric =>
	m === 'my-gold' || m === 'my-cs' || m === 'my-level';

export const METRIC_NAMES: Record<TeamMetric, string> = { gold: 'Gold', kills: 'Kill', cs: 'CS' };
const OWN_NAMES: Record<OwnMetric, string> = {
	'my-gold': 'Your gold',
	'my-cs': 'Your CS',
	'my-level': 'Your level'
};
const OWN_KEY: Record<OwnMetric, 'gold' | 'cs' | 'level'> = {
	'my-gold': 'gold',
	'my-cs': 'cs',
	'my-level': 'level'
};

const numbers = new Intl.NumberFormat('en-GB');

/**
 * At most `target` points: the input is cut into `target` buckets of consecutive points and
 * the point of largest magnitude is kept from each (the first on a tie). Input that is
 * already short enough comes back as it is.
 */
export function downsample<T extends ValuePoint>(points: readonly T[], target: number): T[] {
	if (!(target >= 1)) return [];
	const n = points.length;
	if (n <= target) return [...points];
	const out: T[] = [];
	for (let b = 0; b < target; b++) {
		const from = Math.floor((b * n) / target);
		const to = Math.floor(((b + 1) * n) / target);
		let best = points[from]!;
		for (let i = from + 1; i < to; i++) {
			const p = points[i]!;
			if (Math.abs(p.value) > Math.abs(best.value)) best = p;
		}
		out.push(best);
	}
	return out;
}

const MINUS = '−';

/** `+3`, `−5`, `0`: a real minus sign (U+2212), rounded to a whole number. */
export function formatSigned(value: number): string {
	const n = Math.round(value);
	if (n === 0 || !Number.isFinite(n)) return '0';
	return n > 0 ? `+${n}` : `${MINUS}${-n}`;
}

/** Gold: `+1.2k` from a thousand up, else as formatSigned. */
export function formatSignedGold(value: number): string {
	const n = Math.round(value);
	if (Math.abs(n) < 1000 || !Number.isFinite(n)) return formatSigned(n);
	const k = (Math.abs(n) / 1000).toFixed(1).replace(/\.0$/, '');
	return `${n > 0 ? '+' : MINUS}${k}k`;
}

const formatterFor = (metric: TeamMetric) => (metric === 'gold' ? formatSignedGold : formatSigned);

export type GraphView =
	| { state: 'noSamples' }
	| { state: 'noSide'; message: string }
	| { state: 'noMetric' }
	| { state: 'tooSparse'; message: string }
	| { state: 'curve'; line: string; area: string; summary: string; mirrored: boolean };

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The finite values of an own metric, with their times. */
function ownValued(own: readonly OwnPoint[], metric: OwnMetric): ValuePoint[] {
	const key = OWN_KEY[metric];
	const out: ValuePoint[] = [];
	for (const p of own) {
		const v = p[key];
		if (v !== null && Number.isFinite(v)) out.push({ videoTimeS: p.videoTimeS, value: v });
	}
	return out;
}

/**
 * The metrics the picker offers, in order: the team ones when there are team points (shown
 * disabled when the side is unknown), then each own metric with at least two finite values
 * (the threshold of tooSparse).
 */
export function availableMetrics(
	points: readonly AdvantagePoint[],
	own: readonly OwnPoint[]
): Metric[] {
	const out: Metric[] = points.length > 0 ? [...TEAM_METRICS] : [];
	for (const m of OWN_METRICS) if (ownValued(own, m).length >= 2) out.push(m);
	return out;
}

/**
 * What to draw. A team metric's scale is symmetric about zero: the zero line is always the
 * middle and the largest absolute value reaches REACH of the HALF_HEIGHT units, so a game that
 * was always behind sits wholly below the middle. An own metric is one line on a 0..max scale
 * that closes on the bottom. The x axis is video time, 0 to `durationS`.
 */
export function graphView(
	points: readonly AdvantagePoint[],
	own: readonly OwnPoint[],
	side: Side | null,
	choice: Choice,
	durationS: number
): GraphView {
	if (points.length === 0 && availableMetrics(points, own).length === 0) {
		return { state: 'noSamples' };
	}
	if (choice === 'hide') return { state: 'noMetric' };
	// Never draw a curve whose sign is unknowable.
	if (isTeamMetric(choice) && side === null) return { state: 'noSide', message: NO_SIDE_MESSAGE };

	const valued: ValuePoint[] = [];
	if (isOwnMetric(choice)) {
		valued.push(...ownValued(own, choice));
	} else {
		for (const p of points) {
			const v = p[choice];
			if (v !== null) valued.push({ videoTimeS: p.videoTimeS, value: v });
		}
	}
	if (valued.length < 2) {
		return {
			state: 'tooSparse',
			message: choice === 'gold' || choice === 'my-gold' ? NO_GOLD_MESSAGE : NO_DATA_MESSAGE
		};
	}

	const end = valued[valued.length - 1]!.value;
	const shown = downsample(valued, TARGET_POINTS);
	const maxAbs = Math.max(...shown.map((p) => Math.abs(p.value)));
	const scale = maxAbs === 0 ? 1 : maxAbs;
	const mirrored = isTeamMetric(choice);
	const xy = shown.map((p) => {
		const ratio = durationS > 0 ? Math.min(1, Math.max(0, p.videoTimeS / durationS)) : 0;
		return {
			x: round2(ratio * VIEW_WIDTH),
			y: round2(
				mirrored
					? HALF_HEIGHT - (p.value / scale) * REACH
					: VIEW_HEIGHT - (p.value / scale) * (2 * REACH)
			)
		};
	});
	const first = xy[0]!;
	const last = xy[xy.length - 1]!;
	const line = xy.map((q, i) => `${i === 0 ? 'M' : 'L'} ${q.x},${q.y}`).join(' ');
	// A team area closes on the zero line, an own one on the bottom of the box.
	const base = mirrored ? HALF_HEIGHT : VIEW_HEIGHT;
	const area =
		`M ${first.x},${base} ` + xy.map((q) => `L ${q.x},${q.y}`).join(' ') + ` L ${last.x},${base} Z`;

	if (isOwnMetric(choice)) {
		return {
			state: 'curve',
			line,
			area,
			mirrored,
			summary: `${OWN_NAMES[choice]} · ${numbers.format(end)} at end`
		};
	}
	let peak = valued[0]!.value;
	for (const p of valued) if (Math.abs(p.value) > Math.abs(peak)) peak = p.value;
	const format = formatterFor(choice);
	return {
		state: 'curve',
		line,
		area,
		mirrored,
		summary: `${METRIC_NAMES[choice]} diff · ${format(end)} at end · peak ${format(peak)}`
	};
}

/**
 * The first choice shown: gold difference when the side is known and two gold points exist,
 * else the first own metric with data, else gold when there are team points (so the message for
 * an unknown side or too little data shows), else hide.
 */
export function defaultMetric(
	points: readonly AdvantagePoint[],
	own: readonly OwnPoint[],
	side: Side | null
): Choice {
	let withGold = 0;
	for (const p of points) if (p.gold !== null) withGold += 1;
	if (side !== null && withGold >= 2) return 'gold';
	const mine = availableMetrics([], own)[0];
	if (mine !== undefined) return mine;
	return points.length > 0 ? 'gold' : 'hide';
}

/**
 * The video time under a pointer: a finite number in 0..durationS, or null when the box has
 * no usable width (a non-finite time would make `currentTime` throw).
 */
export function timeAtX(
	clientX: number,
	left: number,
	width: number,
	durationS: number
): number | null {
	if (![clientX, left, width, durationS].every(Number.isFinite)) return null;
	if (width <= 0 || durationS < 0) return null;
	const ratio = Math.min(1, Math.max(0, (clientX - left) / width));
	return ratio * durationS;
}

/** `t` held inside 0..durationS; 0 for anything that is not a number. */
export function clampTime(t: number, durationS: number): number {
	if (!Number.isFinite(t) || !Number.isFinite(durationS) || durationS <= 0) return 0;
	return Math.min(durationS, Math.max(0, t));
}

/** The last non-null value of the team metric at or before `t` (points are in time order), or null. */
export function valueAt(
	points: readonly AdvantagePoint[],
	metric: TeamMetric,
	t: number
): number | null {
	let found: number | null = null;
	for (const p of points) {
		if (p.videoTimeS > t) break;
		const v = p[metric];
		if (v !== null) found = v;
	}
	return found;
}

/** The same for an own metric. */
export function ownValueAt(own: readonly OwnPoint[], metric: OwnMetric, t: number): number | null {
	let found: number | null = null;
	for (const p of ownValued(own, metric)) {
		if (p.videoTimeS > t) break;
		found = p.value;
	}
	return found;
}

/**
 * `12:34, gold +1.2k`, or `12:34, 2,450 gold` for an own metric; the time alone when there is
 * no value yet or nothing is shown.
 */
export function valueText(
	t: number,
	points: readonly AdvantagePoint[],
	own: readonly OwnPoint[],
	choice: Choice
): string {
	const time = formatLength(t);
	if (choice === 'hide') return time;
	if (isOwnMetric(choice)) {
		const v = ownValueAt(own, choice, t);
		if (v === null) return time;
		const n = numbers.format(v);
		const text = choice === 'my-gold' ? `${n} gold` : choice === 'my-cs' ? `${n} CS` : `Level ${n}`;
		return `${time}, ${text}`;
	}
	const v = valueAt(points, choice, t);
	if (v === null) return time;
	const name = choice === 'cs' ? 'CS' : choice;
	return `${time}, ${name} ${formatterFor(choice)(v)}`;
}

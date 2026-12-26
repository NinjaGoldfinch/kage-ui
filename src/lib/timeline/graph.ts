/**
 * The advantage graph, and the ruler's tick spacing.
 *
 * `graphView` returns which of five states a recording is in, so the
 * component renders one of five things instead of reaching into several
 * elements to undo what the last call did.
 */

import { formatSigned, formatSignedGold, formatTime } from './format.js';
import type { TintKey } from './markers.js';
import type { AdvantageSample, OwnSample, Side, ViewingWindow } from './types.js';

/**
 * Buckets `points` down to at most `target` entries, keeping the largest
 * magnitude in each bucket.
 *
 * Max-*abs* rather than max: on a signed series the interesting value in a
 * bucket is the biggest swing either way, and plain max would quietly drop
 * every trough, turning a game you were losing into a flat line.
 *
 * A `target` of zero or less returns nothing, and anything already short
 * enough is returned as-is rather than copied.
 */
export function downsample<T extends { v: number }>(points: T[], target: number): T[] {
	if (target <= 0) return [];
	if (points.length <= target) return points;

	const size = points.length / target;
	const out: T[] = [];
	for (let i = 0; i < target; i++) {
		const slice = points.slice(Math.floor(i * size), Math.floor((i + 1) * size));
		if (slice.length === 0) continue;
		out.push(slice.reduce((a, b) => (Math.abs(b.v) > Math.abs(a.v) ? b : a)));
	}
	return out;
}

/**
 * Candidate spacings for labelled ruler ticks, coarsest wins.
 *
 * Every entry divides cleanly by 4, so the minor ticks between them land on
 * whole seconds.
 */
export const RULER_STEPS = [15, 30, 60, 120, 300, 600, 900];

/** At most this many labels on the ruler, whatever the span. */
export const MAX_RULER_LABELS = 16;

/**
 * The gap between labelled ticks for a window of `span` seconds.
 *
 * The first step that keeps the label count under the cap, falling back to
 * the coarsest available for a span longer than any of them can cover. A
 * four-hour recording gets crowded ticks rather than none.
 */
export function rulerStep(
	span: number,
	steps: readonly number[] = RULER_STEPS,
	maxLabels: number = MAX_RULER_LABELS
): number {
	return steps.find((step) => span / step <= maxLabels) ?? steps[steps.length - 1]!;
}

/**
 * The least gap, in pixels, between two ruler labels. A label such as `1:00:00`
 * in `text-xs` is under 50 px wide; 80 leaves room for an end label pinned
 * flush right beside its neighbour.
 */
export const RULER_LABEL_MIN_PX = 80;

/**
 * The step between labelled ticks for a track `trackWidthPx` wide: the first
 * step that fits the width, capped at `MAX_RULER_LABELS`. A span too long for
 * even the coarsest step keeps the coarsest, as `rulerStep` does.
 */
export function rulerLabelStep(span: number, trackWidthPx: number): number {
	const cap = Math.min(
		MAX_RULER_LABELS,
		Math.max(1, Math.floor(trackWidthPx / RULER_LABEL_MIN_PX))
	);
	return rulerStep(span, RULER_STEPS, cap);
}

/** A ruler label: its time and how it sits on its tick. */
export type RulerLabel = { t: number; align: 'start' | 'centre' | 'end' };

/**
 * The ruler's labels for a window of `span` seconds on a track `trackWidthPx`
 * wide. Pure.
 *
 * Ticks fall every `rulerLabelStep` seconds from 0. Time 0 is pinned flush
 * left (`start`); a later tick within half of `RULER_LABEL_MIN_PX` of the right
 * end is pinned flush right (`end`); the rest are centred. When an `end` label
 * and the one before it are closer than `RULER_LABEL_MIN_PX`, the earlier one
 * is dropped, or the `end` one if the earlier one is the `start` label, so the
 * ruler always begins at 0. Where no step spaces the labels far enough (a very
 * long span), the coarsest step is kept.
 *
 * A span or width that is not a positive finite number gives `[]`.
 */
export function rulerLabels(span: number, trackWidthPx: number): RulerLabel[] {
	if (!Number.isFinite(span) || !Number.isFinite(trackWidthPx)) return [];
	if (span <= 0 || trackWidthPx <= 0) return [];
	const step = rulerLabelStep(span, trackWidthPx);
	const px = (t: number) => (t / span) * trackWidthPx;
	const labels: RulerLabel[] = [];
	for (let i = 0; i * step <= span; i++) {
		const t = i * step;
		const align =
			i === 0
				? 'start'
				: trackWidthPx - px(t) <= RULER_LABEL_MIN_PX / 2
					? 'end'
					: 'centre';
		labels.push({ t, align });
	}
	if (labels.length >= 2) {
		const last = labels[labels.length - 1]!;
		const before = labels[labels.length - 2]!;
		if (last.align === 'end' && px(last.t) - px(before.t) < RULER_LABEL_MIN_PX) {
			if (before.align === 'start') labels.pop();
			else labels.splice(labels.length - 2, 1);
		}
	}
	return labels;
}

// --- The advantage curve ---------------------------------------------------

/** What the metric picker offers. `none` hides the curve without hiding it. */
export type MetricKey = 'none' | TeamMetric | OwnMetric;

/** A difference, ours minus theirs: its sign needs a side. */
export type TeamMetric = 'gold' | 'kills' | 'cs';
/** The player's own figure: not a difference, so it needs no side. */
export type OwnMetric = 'my-gold' | 'my-cs' | 'my-level';

const TEAM_METRICS = ['gold', 'kills', 'cs'] as const satisfies readonly TeamMetric[];
const OWN_METRICS = ['my-gold', 'my-cs', 'my-level'] as const satisfies readonly OwnMetric[];

export function isTeamMetric(m: MetricKey): m is TeamMetric {
	return (TEAM_METRICS as readonly string[]).includes(m);
}

export function isOwnMetric(m: MetricKey): m is OwnMetric {
	return (OWN_METRICS as readonly string[]).includes(m);
}

const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

export const METRIC_META: Record<
	Exclude<MetricKey, 'none'>,
	{ label: string; empty: string; format: (v: number) => string }
> = {
	gold: {
		label: 'Gold diff',
		// Its own message, because its absence has its own cause. Gold comes from
		// the post-game match timeline, so a custom or a practice game never has
		// one, and a real game does not have one until the deferred patch lands.
		// Falling back to the generic "not enough data" would read as a bug in all
		// three cases.
		empty: 'No gold data for this recording',
		format: formatSignedGold
	},
	kills: { label: 'Kill diff', empty: 'Not enough data to plot', format: formatSigned },
	cs: { label: 'CS diff', empty: 'Not enough data to plot', format: formatSigned },
	'my-gold': {
		label: 'Your gold',
		empty: 'No gold data for this recording',
		format: (v) => whole.format(v)
	},
	'my-cs': { label: 'Your CS', empty: 'Not enough data to plot', format: (v) => whole.format(v) },
	'my-level': {
		label: 'Your level',
		empty: 'Not enough data to plot',
		format: (v) => whole.format(v)
	}
};

/**
 * What the timeline should show for a recording.
 *
 * Five states, and they are not interchangeable. `noSamples` is a recording
 * with neither samples nor own stats; `noSide` is one where we were never
 * matched to a side, so every diff's sign is unknowable; `noMetric` is the user
 * choosing to hide the curve; `tooSparse` is a metric that exists but has
 * fewer than two points. Only the last-but-one draws anything.
 *
 * The distinction that matters most is `noSide`. Showing a diff anyway would
 * risk telling someone they were ahead in a game they lost.
 *
 * Every state says whether the picker is drawn (`picker`) and which of its
 * items cannot be chosen (`disabled`).
 */
export type GraphView =
	| { kind: 'noSamples'; summary: string; picker: 'hidden'; disabled: readonly MetricKey[] }
	| { kind: 'noSide'; summary: string; picker: 'shown'; disabled: readonly MetricKey[] }
	| { kind: 'noMetric'; summary: string; picker: 'shown'; disabled: readonly MetricKey[] }
	| { kind: 'tooSparse'; summary: string; picker: 'shown'; disabled: readonly MetricKey[] }
	| {
			kind: 'curve';
			/** The metric's name, for the heading. */
			label: string;
			summary: string;
			picker: 'shown';
			disabled: readonly MetricKey[];
			line: string;
			area: string;
			/** The map side we played; null only for an own curve with no side known. */
			side: Side | null;
			/** True for a team metric, drawn about a baseline; false for an own one. */
			mirrored: boolean;
			/** The last value of the metric, in the form the heading prints it. */
			end: string;
			/** The same value as a number, for its colour. */
			last: number;
	  };

/**
 * A map side from whatever an app calls its team.
 *
 * The recorder passes its `our_team` (`'ORDER'` or `'CHAOS'`); the web app
 * passes Riot's `teamId` (`100` or `200`); `'blue'` and `'red'` pass through.
 * Nothing case-folds or parses: `'Order'` and `'100'` are not accepted, and
 * anything else is null, because a guessed side would flip the graph.
 */
export function sideFromTeam(team: unknown): Side | null {
	if (team === 'ORDER' || team === 'blue' || team === 100) return 'blue';
	if (team === 'CHAOS' || team === 'red' || team === 200) return 'red';
	return null;
}

function valueOf(sample: AdvantageSample, metric: MetricKey): number | null {
	switch (metric) {
		case 'gold':
			return sample.gold;
		case 'kills':
			return sample.kills;
		case 'cs':
			return sample.cs;
		default:
			return null;
	}
}

/**
 * The metric at the playhead: the last sample at or before it whose metric is
 * not null, or null before the first one. Samples are in time order.
 *
 * Null when `side` is null: the diff's sign is unknowable, as in `graphView`.
 */
export function metricAt(
	samples: readonly AdvantageSample[],
	metric: MetricKey,
	side: Side | null,
	videoTimeS: number
): number | null {
	if (side === null) return null;
	let found: number | null = null;
	for (const s of samples) {
		if (s.videoTimeS > videoTimeS) break;
		const v = valueOf(s, metric);
		if (v !== null) found = v;
	}
	return found;
}

/**
 * In seconds: the furthest a gold reading may be from its event and still be
 * used, inclusive.
 */
export const GOLD_READING_MAX_GAP_S = 90;

/**
 * How the gold difference moved around the events at `timesS`: the gold of the
 * first finite reading strictly after the latest event, minus the gold of the
 * last finite reading strictly before the earliest.
 *
 * `timesS` may be in any order; `samples` are in time order. Gold is already
 * ours minus theirs, so a positive swing went our way (do not flip by `side`).
 * An event falling exactly on a reading uses the readings either side of it.
 *
 * The 90-second limit (`GOLD_READING_MAX_GAP_S`) exists because gold comes from
 * the match timeline, about one reading a minute, and a custom or practice game
 * has none. The swing covers everything that happened between the two
 * readings, not only the events themselves.
 *
 * Returns `null` when the swing is not known (`side` is null, `timesS` is
 * empty, either reading is missing, or either is more than
 * `GOLD_READING_MAX_GAP_S` from its event) and `0` when both readings are known
 * and even.
 */
export function goldSwing(
	samples: readonly AdvantageSample[],
	side: Side | null,
	timesS: readonly number[]
): number | null {
	if (side === null || timesS.length === 0) return null;
	const first = Math.min(...timesS);
	const last = Math.max(...timesS);

	let beforeTime = 0;
	let beforeGold: number | null = null;
	let afterTime = 0;
	let afterGold: number | null = null;
	for (const s of samples) {
		if (!isFiniteNumber(s.gold)) continue;
		if (s.videoTimeS < first) {
			beforeTime = s.videoTimeS;
			beforeGold = s.gold;
		} else if (s.videoTimeS > last) {
			afterTime = s.videoTimeS;
			afterGold = s.gold;
			break;
		}
	}

	if (beforeGold === null || afterGold === null) return null;
	if (first - beforeTime > GOLD_READING_MAX_GAP_S || afterTime - last > GOLD_READING_MAX_GAP_S) {
		return null;
	}
	return afterGold - beforeGold;
}

/**
 * The colour of a difference: `team-blue` when we are ahead, `team-red` when we
 * are behind, `text-2` at zero or with no value. The printed sign stays, so
 * colour is never the only signal.
 */
export function figureTint(value: number | null): TintKey {
	if (value === null || value === 0) return 'text-2';
	return value > 0 ? 'team-blue' : 'team-red';
}

function ownValueOf(o: OwnSample, m: OwnMetric): number | null {
	switch (m) {
		case 'my-gold':
			return o.gold;
		case 'my-cs':
			return o.cs;
		case 'my-level':
			return o.level;
	}
}

function isFiniteNumber(v: number | null | undefined): v is number {
	return typeof v === 'number' && Number.isFinite(v);
}

/** The points of a series whose value is a finite number. */
function finitePoints<T>(
	items: readonly T[],
	time: (item: T) => number,
	value: (item: T) => number | null
): { t: number; v: number }[] {
	const out: { t: number; v: number }[] = [];
	for (const item of items) {
		const v = value(item);
		if (isFiniteNumber(v)) out.push({ t: time(item), v });
	}
	return out;
}

/** The last finite value at or before `t` in a time-ordered series, or null. */
function lastAt<T>(
	items: readonly T[],
	time: (item: T) => number,
	value: (item: T) => number | null,
	t: number
): number | null {
	let found: number | null = null;
	for (const item of items) {
		if (time(item) > t) break;
		const v = value(item);
		if (isFiniteNumber(v)) found = v;
	}
	return found;
}

/** An own metric at the playhead: the last finite value at or before it, or null. */
export function ownAt(
	own: readonly OwnSample[],
	metric: OwnMetric,
	videoTimeS: number
): number | null {
	return lastAt(own, (o) => o.videoTimeS, (o) => ownValueOf(o, metric), videoTimeS);
}

/**
 * The metrics worth offering: the three team ones when there are samples, then
 * each own one with at least two finite values. `none` is not in it.
 */
export function availableMetrics(
	samples: readonly AdvantageSample[],
	own: readonly OwnSample[]
): MetricKey[] {
	const out: MetricKey[] = samples.length > 0 ? [...TEAM_METRICS] : [];
	for (const m of OWN_METRICS) {
		if (finitePoints(own, (o) => o.videoTimeS, (o) => ownValueOf(o, m)).length >= 2) out.push(m);
	}
	return out;
}

/**
 * The metric to start on: gold when the side is known and gold has two values;
 * else the first own metric on offer; else gold when there are samples, so the
 * "side unknown" or "not enough data" message shows; else none.
 */
export function defaultMetric(
	samples: readonly AdvantageSample[],
	own: readonly OwnSample[],
	side: Side | null
): MetricKey {
	if (
		side !== null &&
		finitePoints(samples, (s) => s.videoTimeS, (s) => s.gold).length >= 2
	) {
		return 'gold';
	}
	const firstOwn = availableMetrics(samples, own).find(isOwnMetric);
	if (firstOwn) return firstOwn;
	return samples.length > 0 ? 'gold' : 'none';
}

const VALUE_WORDS: Record<TeamMetric, string> = { gold: 'gold', kills: 'kills', cs: 'CS' };

/**
 * What a screen reader hears for the playhead: the time and the value, such as
 * `12:34, gold +1.2k` or `12:34, level 11`.
 *
 * The value is the last finite one at or before `t`. The time is measured from
 * `originS`, as the visible playhead label is, so what is said matches what is
 * shown. Just the time when there is no metric, no value yet, or a team metric
 * with no side.
 */
export function valueText(
	t: number,
	samples: readonly AdvantageSample[],
	own: readonly OwnSample[],
	metric: MetricKey,
	side: Side | null,
	originS = 0
): string {
	const time = formatTime(Math.max(0, t - originS));
	if (isTeamMetric(metric)) {
		if (side === null) return time;
		const v = lastAt(samples, (s) => s.videoTimeS, (s) => valueOf(s, metric), t);
		return v === null ? time : `${time}, ${VALUE_WORDS[metric]} ${METRIC_META[metric].format(v)}`;
	}
	if (isOwnMetric(metric)) {
		const v = ownAt(own, metric, t);
		if (v === null) return time;
		const n = METRIC_META[metric].format(v);
		return metric === 'my-level' ? `${time}, level ${n}` : `${time}, ${n} ${metric === 'my-gold' ? 'gold' : 'CS'}`;
	}
	return time;
}

/** The SVG viewBox this draws into, which the component must match. */
export const GRAPH_WIDTH = 1000;
export const GRAPH_HEIGHT = 100;

export function graphView(
	samples: readonly AdvantageSample[],
	own: readonly OwnSample[],
	metric: MetricKey,
	side: Side | null,
	window: ViewingWindow,
	windowFraction: (t: number, w: ViewingWindow) => number
): GraphView {
	const ownOffered = availableMetrics([], own).length > 0;
	if (samples.length === 0 && !ownOffered) {
		return {
			kind: 'noSamples',
			summary: 'No metric data for this recording',
			picker: 'hidden',
			disabled: []
		};
	}

	// A team metric is a difference, so its sign needs a side. An own metric is
	// the player's own figure and never does. With the curve off and nothing own
	// to show, an unknown side is still what the recording is about.
	const disabled: readonly MetricKey[] = side === null ? TEAM_METRICS : [];
	if (side === null && (isTeamMetric(metric) || (metric === 'none' && !ownOffered))) {
		return {
			kind: 'noSide',
			summary: 'Team side unknown — diff unavailable',
			picker: 'shown',
			disabled
		};
	}

	if (metric === 'none') return { kind: 'noMetric', summary: '', picker: 'shown', disabled };

	const meta = METRIC_META[metric];
	const x = (t: number) => windowFraction(t, window) * GRAPH_WIDTH;

	if (isOwnMetric(metric)) {
		const points = finitePoints(own, (o) => o.videoTimeS, (o) => ownValueOf(o, metric));
		if (points.length < 2) return { kind: 'tooSparse', summary: meta.empty, picker: 'shown', disabled };

		const reduced = downsample(points, 500);
		const bound = Math.max(...reduced.map((p) => p.v));
		// **0 to the largest value, not a difference.** These are the player's
		// own figures, so the baseline is zero and the curve never goes below it;
		// 10 units of headroom keep the peak off the top edge. No side is needed
		// because nothing here has a sign to get wrong.
		const y = (v: number) => (bound <= 0 ? GRAPH_HEIGHT : GRAPH_HEIGHT - (v / bound) * 90);
		const line = reduced
			.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(2)} ${y(p.v).toFixed(2)}`)
			.join(' ');
		const area = `M${x(reduced[0]!.t).toFixed(2)} ${GRAPH_HEIGHT} ${line.slice(1)} L${x(
			reduced[reduced.length - 1]!.t
		).toFixed(2)} ${GRAPH_HEIGHT} Z`;
		const last = points[points.length - 1]!.v;
		const end = meta.format(last);
		return {
			kind: 'curve',
			label: meta.label,
			summary: `${meta.label} · ${end} at end`,
			picker: 'shown',
			disabled,
			line,
			area,
			side,
			mirrored: false,
			end,
			last
		};
	}

	const points = finitePoints(samples, (s) => s.videoTimeS, (s) => valueOf(s, metric));
	if (points.length < 2) return { kind: 'tooSparse', summary: meta.empty, picker: 'shown', disabled };

	const reduced = downsample(points, 500);
	const bound = Math.max(...reduced.map((p) => Math.abs(p.v)));
	// **Symmetric about the baseline, not min-to-max.** A min-to-max scale
	// floats the zero crossing, so a game spent entirely behind renders as a
	// line through the middle and reads as "even". 5 units of headroom each side.
	const mid = GRAPH_HEIGHT / 2;
	const y = (v: number) => (bound === 0 ? mid : mid - (v / bound) * 45);

	const line = reduced
		.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(2)} ${y(p.v).toFixed(2)}`)
		.join(' ');
	// Filled between the curve and the zero line rather than down to the bottom
	// edge, so the ahead/behind split is what communicates the swing.
	const area = `M${x(reduced[0]!.t).toFixed(2)} ${mid} ${line.slice(1)} L${x(
		reduced[reduced.length - 1]!.t
	).toFixed(2)} ${mid} Z`;

	// From the full points: `downsample` keeps the biggest swing in a bucket,
	// so the last reduced value is not always the last value.
	const last = points[points.length - 1]!.v;

	return {
		kind: 'curve',
		label: meta.label,
		summary: `${meta.label} · ${meta.format(last)} at end`,
		picker: 'shown',
		disabled,
		line,
		area,
		side,
		mirrored: true,
		end: meta.format(last),
		last
	};
}

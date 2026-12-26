/**
 * The advantage graph, and the ruler's tick spacing.
 *
 * `graphView` returns which of five states a recording is in, so the
 * component renders one of five things instead of reaching into several
 * elements to undo what the last call did.
 */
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
export declare function downsample<T extends {
    v: number;
}>(points: T[], target: number): T[];
/**
 * Candidate spacings for labelled ruler ticks, coarsest wins.
 *
 * Every entry divides cleanly by 4, so the minor ticks between them land on
 * whole seconds.
 */
export declare const RULER_STEPS: number[];
/** At most this many labels on the ruler, whatever the span. */
export declare const MAX_RULER_LABELS = 16;
/**
 * The gap between labelled ticks for a window of `span` seconds.
 *
 * The first step that keeps the label count under the cap, falling back to
 * the coarsest available for a span longer than any of them can cover. A
 * four-hour recording gets crowded ticks rather than none.
 */
export declare function rulerStep(span: number, steps?: readonly number[], maxLabels?: number): number;
/**
 * The least gap, in pixels, between two ruler labels. A label such as `1:00:00`
 * in `text-xs` is under 50 px wide; 80 leaves room for an end label pinned
 * flush right beside its neighbour.
 */
export declare const RULER_LABEL_MIN_PX = 80;
/**
 * The step between labelled ticks for a track `trackWidthPx` wide: the first
 * step that fits the width, capped at `MAX_RULER_LABELS`. A span too long for
 * even the coarsest step keeps the coarsest, as `rulerStep` does.
 */
export declare function rulerLabelStep(span: number, trackWidthPx: number): number;
/** A ruler label: its time and how it sits on its tick. */
export type RulerLabel = {
    t: number;
    align: 'start' | 'centre' | 'end';
};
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
export declare function rulerLabels(span: number, trackWidthPx: number): RulerLabel[];
/** What the metric picker offers. `none` hides the curve without hiding it. */
export type MetricKey = 'none' | TeamMetric | OwnMetric;
/** A difference, ours minus theirs: its sign needs a side. */
export type TeamMetric = 'gold' | 'kills' | 'cs';
/** The player's own figure: not a difference, so it needs no side. */
export type OwnMetric = 'my-gold' | 'my-cs' | 'my-level';
export declare function isTeamMetric(m: MetricKey): m is TeamMetric;
export declare function isOwnMetric(m: MetricKey): m is OwnMetric;
export declare const METRIC_META: Record<Exclude<MetricKey, 'none'>, {
    label: string;
    empty: string;
    format: (v: number) => string;
}>;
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
export type GraphView = {
    kind: 'noSamples';
    summary: string;
    picker: 'hidden';
    disabled: readonly MetricKey[];
} | {
    kind: 'noSide';
    summary: string;
    picker: 'shown';
    disabled: readonly MetricKey[];
} | {
    kind: 'noMetric';
    summary: string;
    picker: 'shown';
    disabled: readonly MetricKey[];
} | {
    kind: 'tooSparse';
    summary: string;
    picker: 'shown';
    disabled: readonly MetricKey[];
} | {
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
export declare function sideFromTeam(team: unknown): Side | null;
/**
 * The metric at the playhead: the last sample at or before it whose metric is
 * not null, or null before the first one. Samples are in time order.
 *
 * Null when `side` is null: the diff's sign is unknowable, as in `graphView`.
 */
export declare function metricAt(samples: readonly AdvantageSample[], metric: MetricKey, side: Side | null, videoTimeS: number): number | null;
/**
 * In seconds: the furthest a gold reading may be from its event and still be
 * used, inclusive.
 */
export declare const GOLD_READING_MAX_GAP_S = 90;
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
export declare function goldSwing(samples: readonly AdvantageSample[], side: Side | null, timesS: readonly number[]): number | null;
/**
 * The colour of a difference: `team-blue` when we are ahead, `team-red` when we
 * are behind, `text-2` at zero or with no value. The printed sign stays, so
 * colour is never the only signal.
 */
export declare function figureTint(value: number | null): TintKey;
/** An own metric at the playhead: the last finite value at or before it, or null. */
export declare function ownAt(own: readonly OwnSample[], metric: OwnMetric, videoTimeS: number): number | null;
/**
 * The metrics worth offering: the three team ones when there are samples, then
 * each own one with at least two finite values. `none` is not in it.
 */
export declare function availableMetrics(samples: readonly AdvantageSample[], own: readonly OwnSample[]): MetricKey[];
/**
 * The metric to start on: gold when the side is known and gold has two values;
 * else the first own metric on offer; else gold when there are samples, so the
 * "side unknown" or "not enough data" message shows; else none.
 */
export declare function defaultMetric(samples: readonly AdvantageSample[], own: readonly OwnSample[], side: Side | null): MetricKey;
/**
 * What a screen reader hears for the playhead: the time and the value, such as
 * `12:34, gold +1.2k` or `12:34, level 11`.
 *
 * The value is the last finite one at or before `t`. The time is measured from
 * `originS`, as the visible playhead label is, so what is said matches what is
 * shown. Just the time when there is no metric, no value yet, or a team metric
 * with no side.
 */
export declare function valueText(t: number, samples: readonly AdvantageSample[], own: readonly OwnSample[], metric: MetricKey, side: Side | null, originS?: number): string;
/** The SVG viewBox this draws into, which the component must match. */
export declare const GRAPH_WIDTH = 1000;
export declare const GRAPH_HEIGHT = 100;
export declare function graphView(samples: readonly AdvantageSample[], own: readonly OwnSample[], metric: MetricKey, side: Side | null, window: ViewingWindow, windowFraction: (t: number, w: ViewingWindow) => number): GraphView;

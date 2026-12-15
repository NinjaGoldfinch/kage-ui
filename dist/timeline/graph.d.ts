/**
 * The advantage graph, and the ruler's tick spacing.
 *
 * `graphView` returns which of five states a recording is in, so the
 * component renders one of five things instead of reaching into several
 * elements to undo what the last call did.
 */
import type { AdvantageSample, Side, ViewingWindow } from './types.js';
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
/** What the metric picker offers. `none` hides the curve without hiding it. */
export type MetricKey = 'none' | 'gold' | 'kills' | 'cs';
export declare const METRIC_META: Record<Exclude<MetricKey, 'none'>, {
    label: string;
    empty: string;
    format: (v: number) => string;
}>;
/**
 * What the timeline should show for a recording.
 *
 * Five states, and they are not interchangeable. `noSamples` is a recording
 * made before the poller existed; `noSide` is one where we were never matched
 * to a side, so every diff's sign is unknowable; `noMetric` is the user
 * choosing to hide the curve; `tooSparse` is a metric that exists but has
 * fewer than two points. Only the last draws anything.
 *
 * The distinction that matters most is `noSide`. Showing the curve anyway
 * would risk telling someone they were ahead in a game they lost.
 */
export type GraphView = {
    kind: 'noSamples';
    summary: string;
    picker: 'hidden';
} | {
    kind: 'noSide';
    summary: string;
    picker: 'disabled';
} | {
    kind: 'noMetric';
    summary: string;
    picker: 'enabled';
} | {
    kind: 'tooSparse';
    summary: string;
    picker: 'enabled';
} | {
    kind: 'curve';
    /** The metric's name, for the heading. */
    label: string;
    summary: string;
    picker: 'enabled';
    line: string;
    area: string;
    /** The map side we played, which decides the fill and the legend. */
    side: Side;
    /** The last value of the metric, in the form the heading prints it. */
    end: string;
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
/** The SVG viewBox this draws into, which the component must match. */
export declare const GRAPH_WIDTH = 1000;
export declare const GRAPH_HEIGHT = 100;
export declare function graphView(samples: readonly AdvantageSample[], metric: MetricKey, side: Side | null, window: ViewingWindow, windowFraction: (t: number, w: ViewingWindow) => number): GraphView;

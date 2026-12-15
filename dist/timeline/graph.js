/**
 * The advantage graph, and the ruler's tick spacing.
 *
 * `graphView` returns which of five states a recording is in, so the
 * component renders one of five things instead of reaching into several
 * elements to undo what the last call did.
 */
import { formatSigned, formatSignedGold } from './format.js';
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
export function downsample(points, target) {
    if (target <= 0)
        return [];
    if (points.length <= target)
        return points;
    const size = points.length / target;
    const out = [];
    for (let i = 0; i < target; i++) {
        const slice = points.slice(Math.floor(i * size), Math.floor((i + 1) * size));
        if (slice.length === 0)
            continue;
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
export function rulerStep(span, steps = RULER_STEPS, maxLabels = MAX_RULER_LABELS) {
    return steps.find((step) => span / step <= maxLabels) ?? steps[steps.length - 1];
}
export const METRIC_META = {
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
    cs: { label: 'CS diff', empty: 'Not enough data to plot', format: formatSigned }
};
/**
 * A map side from whatever an app calls its team.
 *
 * The recorder passes its `our_team` (`'ORDER'` or `'CHAOS'`); the web app
 * passes Riot's `teamId` (`100` or `200`); `'blue'` and `'red'` pass through.
 * Nothing case-folds or parses: `'Order'` and `'100'` are not accepted, and
 * anything else is null, because a guessed side would flip the graph.
 */
export function sideFromTeam(team) {
    if (team === 'ORDER' || team === 'blue' || team === 100)
        return 'blue';
    if (team === 'CHAOS' || team === 'red' || team === 200)
        return 'red';
    return null;
}
function valueOf(sample, metric) {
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
export function metricAt(samples, metric, side, videoTimeS) {
    if (side === null)
        return null;
    let found = null;
    for (const s of samples) {
        if (s.videoTimeS > videoTimeS)
            break;
        const v = valueOf(s, metric);
        if (v !== null)
            found = v;
    }
    return found;
}
/** The SVG viewBox this draws into, which the component must match. */
export const GRAPH_WIDTH = 1000;
export const GRAPH_HEIGHT = 100;
export function graphView(samples, metric, side, window, windowFraction) {
    if (samples.length === 0) {
        return { kind: 'noSamples', summary: 'No metric data for this recording', picker: 'hidden' };
    }
    if (!side) {
        return {
            kind: 'noSide',
            summary: 'Team side unknown — diff unavailable',
            picker: 'disabled'
        };
    }
    if (metric === 'none')
        return { kind: 'noMetric', summary: '', picker: 'enabled' };
    const meta = METRIC_META[metric];
    const points = samples
        .map((s) => ({ t: s.videoTimeS, v: valueOf(s, metric) }))
        .filter((p) => p.v !== null);
    if (points.length < 2) {
        return { kind: 'tooSparse', summary: meta.empty, picker: 'enabled' };
    }
    const reduced = downsample(points, 500);
    const bound = Math.max(...reduced.map((p) => Math.abs(p.v)));
    const x = (t) => windowFraction(t, window) * GRAPH_WIDTH;
    // **Symmetric about the baseline, not min-to-max.** A min-to-max scale
    // floats the zero crossing, so a game spent entirely behind renders as a
    // line through the middle and reads as "even". 5 units of headroom each side.
    const mid = GRAPH_HEIGHT / 2;
    const y = (v) => (bound === 0 ? mid : mid - (v / bound) * 45);
    const line = reduced
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(2)} ${y(p.v).toFixed(2)}`)
        .join(' ');
    // Filled between the curve and the zero line rather than down to the bottom
    // edge, so the ahead/behind split is what communicates the swing.
    const area = `M${x(reduced[0].t).toFixed(2)} ${mid} ${line.slice(1)} L${x(reduced[reduced.length - 1].t).toFixed(2)} ${mid} Z`;
    // From the full points: `downsample` keeps the biggest swing in a bucket,
    // so the last reduced value is not always the last value.
    const last = points[points.length - 1].v;
    return {
        kind: 'curve',
        label: meta.label,
        summary: `${meta.label} · ${meta.format(last)} at end`,
        picker: 'enabled',
        line,
        area,
        side,
        end: meta.format(last)
    };
}

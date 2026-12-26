/**
 * The small shapes every app maps its own data to. Nothing here knows a row, a
 * table or a transport.
 */
/** A side of the map. ORDER is Blue and CHAOS is Red. */
export type Side = 'blue' | 'red';
/**
 * Something that happened at a moment in the video.
 *
 * `label`, when present, is the marker's own text and wins over anything read
 * from `payload`. `payload` is already parsed.
 *
 * `ours` says whose way it went and wins over what the kind would say: `true`
 * is our way, `false` the enemy's, and `'unknown'` is one the app draws but
 * cannot say whose it was. Left out, the kind decides. It has no effect on a
 * kind this build has no entry for, which stays `muted` whatever `ours` says.
 *
 * `takenBy` is the side that took it (for a building, the side that destroyed
 * it). It is read by `markerLabel` and `markerRowTint`, and still only when
 * `ours` is `'unknown'`.
 */
export type TimelineMarker = {
    kind: string;
    videoTimeS: number;
    label?: string;
    payload?: Readonly<Record<string, unknown>>;
    ours?: boolean | 'unknown';
    takenBy?: Side;
};
/** One reading of the advantage metrics. Each value is ours minus theirs. */
export type AdvantageSample = {
    videoTimeS: number;
    gold: number | null;
    kills: number | null;
    cs: number | null;
};
/**
 * One reading of the player's own stats. These are the player's own numbers,
 * not a difference between sides, so they need no side to be read.
 */
export type OwnSample = {
    videoTimeS: number;
    gold: number | null;
    cs: number | null;
    level: number | null;
};
/** The slice of the file the player treats as the game, in video seconds. */
export type ViewingWindow = {
    start: number;
    end: number;
    span: number;
};

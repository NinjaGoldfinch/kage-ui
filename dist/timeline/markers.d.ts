/**
 * What a marker looks like, and what it says.
 *
 * `MARKER_PRIORITY`, which decides whose icon a *cluster* shows, is in
 * `clusters.ts` with the clustering that needs it.
 */
import type { Side, TimelineMarker } from './types.js';
/** A lucide icon, by the name `ReviewIcon` maps to a component. */
export type IconKey = 'swords' | 'skull' | 'handshake' | 'flame' | 'crown' | 'eye' | 'bug' | 'castle' | 'gem' | 'star' | 'zap' | 'droplet' | 'circle-dot' | 'pin' | 'pencil' | 'x' | 'check' | 'circle-question-mark' | 'lightbulb';
/**
 * A colour, by the name of its ninja-design token. Never a colour itself:
 * `tints.ts` holds the one table from a name to its `var()`.
 */
export type TintKey = 'team-blue' | 'team-red' | 'text-2' | 'muted';
export interface MarkerStyle {
    icon: IconKey;
    label: string;
    /**
     * Whose way the marker went: the marker's own `ours` when it gives one,
     * otherwise the kind's answer, where every kind but a death is ours.
     * `'unknown'` is a known kind whose owner the app cannot say. Null is a kind
     * this build has no entry for.
     */
    ours: boolean | 'unknown' | null;
}
export declare const MARKER_STYLE: Record<string, MarkerStyle>;
/**
 * A kind with no entry still gets an icon.
 *
 * `kind` is free text and a newer build can write one this one has never
 * heard of; a marker that vanished would be worse than a muted dot.
 *
 * The marker's own `ours` replaces a known kind's, in a new object so the
 * table is never written to.
 */
export declare function markerStyle(marker: TimelineMarker): MarkerStyle;
/**
 * The token a marker is tinted with.
 *
 * What went our way is `team-blue` and what went the enemy's is `team-red`,
 * whichever side of the map we played, as the graph's two halves are. With
 * `ours` `'unknown'`, or no side known, a known kind is `text-2`, and the icon
 * alone tells kinds apart. A kind this build does not know is always `muted`.
 *
 * For list and tooltip rows, `markerRowTint` makes the one exception: an
 * `'unknown'` marker with `takenBy` takes that map side's colour.
 */
export declare function markerTint(style: MarkerStyle, side: Side | null): TintKey;
/**
 * The token a marker's row is tinted with in a tooltip or an app's own event
 * list.
 *
 * Here, and only here, the colour means the map's side: when `ours` resolves
 * to `'unknown'` and `takenBy` is `'blue'` or `'red'`, the row gets `team-blue`
 * or `team-red` to match the `"Blue side: …"` / `"Red side: …"` text, even
 * when the viewer's `side` is null. Every other case stays `markerTint`.
 */
export declare function markerRowTint(marker: TimelineMarker, side: Side | null): TintKey;
export declare function multikillLabel(streak: unknown): string;
/**
 * Whether `payload.dragon_type` names the Elder Dragon.
 *
 * Elder usually decides the game, so it keeps its own `"Elder Dragon"` name
 * while the elemental drakes are named by element via `DRAGON_NAMES`.
 */
export declare function isElder(payload: Readonly<Record<string, unknown>>): boolean;
/**
 * Kinds still recorded but never drawn: the announcer's lines.
 *
 * A multikill, first blood and an ace are each the same moment as a kill the
 * review already shows, so a row or a glyph for one is a second copy of that
 * kill in a louder voice. They stay in the data, since collecting them costs
 * nothing and a later view might want them; the review leaves them out of the
 * timeline, the events list and `[`/`]` alike, so the three never disagree
 * about what a marker is.
 */
export declare const HIDDEN_KINDS: ReadonlySet<string>;
export declare function isShown(marker: TimelineMarker): boolean;
/**
 * What a marker says.
 *
 * Its own `label` when it has a non-empty one. Otherwise the text is built
 * from `payload`; a missing payload, or one that is not a plain object, reads
 * as an empty one, so a kill says "Killed ?" and never throws.
 */
export declare function markerLabel(m: TimelineMarker): string;
/**
 * Markers the recording actually contains, and markers it does not.
 *
 * **A crashed recording ends before the game does, and its markers do not
 * know that.** A marker's time is written live and resolved against whatever
 * alignment was known at that moment, falling back to 1:1 when none has been
 * proven yet. Finalising re-resolves every marker against the final
 * alignment. A recording that never reaches that step keeps the provisional
 * times, and some of them name moments past the end of the file.
 *
 * They are kept rather than dropped: the events happened, and for a game
 * that was never finalised they are the only record that they did. What they
 * cannot do is claim a position on a timeline that does not reach them.
 *
 * **The split is also the evidence.** A marker beyond the footage proves the
 * alignment was never resolved, because a resolved one cannot point past the
 * end of its own recording. So nothing needs to read a "was recovered" flag:
 * the condition that hides the marker is the same condition that justifies
 * saying the times are approximate.
 */
export interface MarkerFootage<T extends TimelineMarker = TimelineMarker> {
    /** In the file, and safe to draw and seek to. */
    inside: T[];
    /** Real events the file does not reach. Listed, never drawn. */
    beyond: T[];
}
export declare function splitByFootage<T extends TimelineMarker>(markers: readonly T[], durationS: number): MarkerFootage<T>;

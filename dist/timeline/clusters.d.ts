/**
 * Marker clustering: several markers close together become one glyph.
 *
 * Markers around a teamfight land within a few pixels of each other at any
 * sensible zoom. Drawing them individually gives an unreadable smear and a
 * click target smaller than a finger, so they collapse into one badge-counted
 * glyph.
 */
import { type IconKey, type MarkerStyle, type TintKey } from './markers.js';
import type { Side, TimelineMarker } from './types.js';
/**
 * Markers closer than this on screen collapse into one glyph.
 *
 * Pixels rather than a percentage: a percentage threshold means something
 * completely different on a 600px-wide window than on a 1600px one, and the
 * finger that has to hit the glyph is the same size on both.
 */
export declare const CLUSTER_PX = 28;
/**
 * The track width markers are clustered at until the track has been measured,
 * so the server's markup and the first client render agree. A measured width
 * replaces it as soon as there is one.
 */
export declare const ASSUMED_TRACK_WIDTH_PX = 640;
/**
 * When several markers collapse into one glyph, this is which icon wins.
 *
 * Ordered by how much the event changes what you are looking for in a VOD:
 * your own deaths and kills first, then objectives by value, with assists
 * last because they are the most numerous and the least individually
 * interesting. A kind not listed ranks after all of these.
 */
export declare const MARKER_PRIORITY: string[];
/**
 * Groups `markers` into clusters by how far apart they are on screen.
 *
 * `xOf` maps a marker to its horizontal position in pixels, which is what
 * keeps this function free of both the window maths and the DOM. It is
 * called once per marker.
 *
 * **Markers must already be ordered by video time**; callers pass them so. The
 * comparison is against the pixel position where the current cluster
 * *started*, not the previous marker's, so a dense run cannot chain into one
 * cluster spanning the whole track: each marker is measured against the
 * cluster's own origin.
 *
 * The clusters hold the caller's own objects.
 */
export declare function clusterMarkers<T extends TimelineMarker>(markers: readonly T[], xOf: (marker: T) => number, clusterPx?: number): T[][];
/** Where `kind` sits in the priority order; unknown kinds sort last. */
export declare function markerRank(kind: string, priority?: readonly string[]): number;
/**
 * The highest-priority marker in `cluster` (used directly when no side has a
 * majority or neither side is counted; `clusterGlyph` narrows to the majority
 * side first when one side has more events).
 *
 * Copies before sorting: the cluster is the array the caller is about to
 * render and reordering it would move the glyph, since its position comes
 * from `cluster[0]`. A cluster is never empty.
 */
export declare function leadMarker<T extends TimelineMarker>(cluster: readonly T[], priority?: readonly string[]): T;
/** One tooltip row of repeated events that share the same label and owner. */
export interface MarkerRow<T extends TimelineMarker = TimelineMarker> {
    label: string;
    ours: MarkerStyle['ours'];
    markers: T[];
}
/**
 * Collapses events in `cluster` with the same `markerLabel` and
 * `markerStyle(m).ours` into one row placed where the first of them appeared.
 */
export declare function groupMarkers<T extends TimelineMarker>(cluster: readonly T[]): MarkerRow<T>[];
/** The icon and colour token drawn for a cluster's glyph. */
export interface ClusterGlyph {
    icon: IconKey;
    tint: TintKey;
}
/**
 * Picks a cluster glyph's icon and colour by counting ours (`ours === true`)
 * against theirs (`ours === false`), one each with no weighting. `'unknown'`
 * and unrecognised kinds count for neither.
 */
export declare function clusterGlyph(cluster: readonly TimelineMarker[], side: Side | null): ClusterGlyph;
/** Where a cluster's glyph is drawn: the mean of its markers' video times. */
export declare function clusterCentre(cluster: readonly TimelineMarker[]): number;

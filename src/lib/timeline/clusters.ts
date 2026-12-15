/**
 * Marker clustering: several markers close together become one glyph.
 *
 * Markers around a teamfight land within a few pixels of each other at any
 * sensible zoom. Drawing them individually gives an unreadable smear and a
 * click target smaller than a finger, so they collapse into one badge-counted
 * glyph.
 */

import type { TimelineMarker } from './types.js';

/**
 * Markers closer than this on screen collapse into one glyph.
 *
 * Pixels rather than a percentage: a percentage threshold means something
 * completely different on a 600px-wide window than on a 1600px one, and the
 * finger that has to hit the glyph is the same size on both.
 */
export const CLUSTER_PX = 28;

/**
 * The track width markers are clustered at until the track has been measured,
 * so the server's markup and the first client render agree. A measured width
 * replaces it as soon as there is one.
 */
export const ASSUMED_TRACK_WIDTH_PX = 640;

/**
 * When several markers collapse into one glyph, this is which icon wins.
 *
 * Ordered by how much the event changes what you are looking for in a VOD:
 * your own deaths and kills first, then objectives by value, with assists
 * last because they are the most numerous and the least individually
 * interesting. A kind not listed ranks after all of these.
 */
export const MARKER_PRIORITY = [
	'multikill',
	'death',
	'kill',
	'baron',
	'dragon',
	'herald',
	'voidgrubs',
	'inhibitor',
	'ace',
	'first_blood',
	'turret',
	'assist'
];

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
export function clusterMarkers<T extends TimelineMarker>(
	markers: readonly T[],
	xOf: (marker: T) => number,
	clusterPx: number = CLUSTER_PX
): T[][] {
	const clusters: T[][] = [];
	let current: T[] | null = null;
	let clusterStartX = Number.NEGATIVE_INFINITY;

	for (const marker of markers) {
		const px = xOf(marker);
		if (current !== null && px - clusterStartX <= clusterPx) {
			current.push(marker);
		} else {
			current = [marker];
			clusters.push(current);
			clusterStartX = px;
		}
	}

	return clusters;
}

/** Where `kind` sits in the priority order; unknown kinds sort last. */
export function markerRank(kind: string, priority: readonly string[] = MARKER_PRIORITY): number {
	const i = priority.indexOf(kind);
	return i === -1 ? priority.length : i;
}

/**
 * The marker whose icon represents a whole cluster.
 *
 * Copies before sorting: the cluster is the array the caller is about to
 * render and reordering it would move the glyph, since its position comes
 * from `cluster[0]`. A cluster is never empty.
 */
export function leadMarker<T extends TimelineMarker>(
	cluster: readonly T[],
	priority: readonly string[] = MARKER_PRIORITY
): T {
	return [...cluster].sort((a, b) => markerRank(a.kind, priority) - markerRank(b.kind, priority))[0]!;
}

/** Where a cluster's glyph is drawn: the mean of its markers' video times. */
export function clusterCentre(cluster: readonly TimelineMarker[]): number {
	return cluster.reduce((sum, m) => sum + m.videoTimeS, 0) / cluster.length;
}

/**
 * The marker lane's geometry: how wide a glyph is, and which glyphs have to
 * become one so that none overlap.
 *
 * Internal to `Timeline.svelte`, so not exported by the package.
 */

import { clusterCentre } from './clusters.js';
import type { TimelineMarker } from './types.js';

/** Pixels in one `--spacing` unit: the geometry below is in those units. */
export const LANE_UNIT_PX = 4;

/** Kept between a glyph and either end of the track, so the track's corner does not clip it. */
export const GLYPH_EDGE = 0.5;

/** Kept between neighbouring glyphs. */
export const GLYPH_GAP = 0.5;

/**
 * The width of the glyph for `count` markers. One marker is its icon in a
 * square. A cluster also has room for the icon, a gap, 8 px for each digit of
 * the count, and padding.
 */
export function glyphUnits(count: number): number {
	return count > 1 ? 5.5 + 2 * String(count).length : 5;
}

/**
 * Joins the clusters whose glyphs would overlap, or come closer than
 * `GLYPH_GAP`, on a track `trackPx` wide.
 *
 * `clusterMarkers` separates clusters by where they start, but a glyph is drawn
 * at its cluster's centre, so two neighbours can be closer than that. `xOf`
 * maps a video time to pixels. The clusters must be in time order, and hold the
 * caller's own objects.
 */
export function separateClusters<T extends TimelineMarker>(
	clusters: readonly (readonly T[])[],
	xOf: (videoTimeS: number) => number,
	trackPx: number
): T[][] {
	// The glyph's box, held inside the track as the component's CSS holds it.
	function box(cluster: readonly T[]) {
		const half = (glyphUnits(cluster.length) * LANE_UNIT_PX) / 2;
		const inset = half + GLYPH_EDGE * LANE_UNIT_PX;
		const centre = Math.max(inset, Math.min(xOf(clusterCentre(cluster)), trackPx - inset));
		return { left: centre - half, right: centre + half };
	}

	const placed: { cluster: T[]; right: number }[] = [];
	for (const next of clusters) {
		let cluster = [...next];
		let { left, right } = box(cluster);
		// A joined glyph is wider and further left, so it can meet the one before.
		let before = placed.at(-1);
		while (before && left < before.right + GLYPH_GAP * LANE_UNIT_PX) {
			placed.pop();
			cluster = [...before.cluster, ...cluster];
			({ left, right } = box(cluster));
			before = placed.at(-1);
		}
		placed.push({ cluster, right });
	}
	return placed.map((p) => p.cluster);
}

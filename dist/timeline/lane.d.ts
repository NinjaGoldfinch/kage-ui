/**
 * The marker lane's geometry: how wide a glyph is, and which glyphs have to
 * become one so that none overlap.
 *
 * Internal to `Timeline.svelte`, so not exported by the package.
 */
import type { TimelineMarker } from './types.js';
/** Pixels in one `--spacing` unit: the geometry below is in those units. */
export declare const LANE_UNIT_PX = 4;
/** Kept between a glyph and either end of the track, so the track's corner does not clip it. */
export declare const GLYPH_EDGE = 0.5;
/** Kept between neighbouring glyphs. */
export declare const GLYPH_GAP = 0.5;
/**
 * The width of the glyph for `count` markers. One marker is its icon in a
 * square. A cluster also has room for the icon, a gap, 8 px for each digit of
 * the count, and padding.
 */
export declare function glyphUnits(count: number): number;
/**
 * Joins the clusters whose glyphs would overlap, or come closer than
 * `GLYPH_GAP`, on a track `trackPx` wide.
 *
 * `clusterMarkers` separates clusters by where they start, but a glyph is drawn
 * at its cluster's centre, so two neighbours can be closer than that. `xOf`
 * maps a video time to pixels. The clusters must be in time order, and hold the
 * caller's own objects.
 */
export declare function separateClusters<T extends TimelineMarker>(clusters: readonly (readonly T[])[], xOf: (videoTimeS: number) => number, trackPx: number): T[][];

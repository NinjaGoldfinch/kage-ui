import { describe, expect, it } from 'vitest';
import { clusterCentre, clusterMarkers } from '../../src/lib/timeline/clusters.js';
import {
	GLYPH_EDGE,
	GLYPH_GAP,
	glyphUnits,
	LANE_UNIT_PX,
	separateClusters
} from '../../src/lib/timeline/lane.js';
import type { TimelineMarker } from '../../src/lib/timeline/types.js';

const at = (videoTimeS: number): TimelineMarker => ({ kind: 'kill', videoTimeS });
/** One pixel a second. */
const px = (videoTimeS: number) => videoTimeS;
const times = (clusters: TimelineMarker[][]) => clusters.map((c) => c.map((m) => m.videoTimeS));

const EDGE_PX = GLYPH_EDGE * LANE_UNIT_PX;
const GAP_PX = GLYPH_GAP * LANE_UNIT_PX;

describe('glyphUnits', () => {
	it('is 20 px for one marker, and widens by 8 px a digit for a cluster', () => {
		expect([1, 2, 9, 10, 99, 100].map((n) => glyphUnits(n) * LANE_UNIT_PX)).toEqual([
			20, 30, 30, 38, 38, 46
		]);
	});
});

describe('separateClusters', () => {
	it('leaves clusters with room between them alone', () => {
		const clusters = [[at(50)], [at(100), at(101)], [at(200)]];
		expect(times(separateClusters(clusters, px, 640))).toEqual([[50], [100, 101], [200]]);
	});

	it('keeps two glyphs that are exactly the gap apart, and joins them any closer', () => {
		const apart = glyphUnits(1) * LANE_UNIT_PX + GAP_PX;
		expect(separateClusters([[at(100)], [at(100 + apart)]], px, 640)).toHaveLength(2);
		expect(separateClusters([[at(100)], [at(99 + apart)]], px, 640)).toHaveLength(1);
	});

	it("joins close clusters in time order, keeping the caller's own objects", () => {
		const markers = [at(100), at(126), at(130)];
		const clusters = clusterMarkers(markers, (m) => px(m.videoTimeS));
		expect(times(clusters)).toEqual([[100, 126], [130]]);
		const [joined, ...rest] = separateClusters(clusters, px, 640);
		expect(rest).toEqual([]);
		joined!.forEach((m, i) => expect(m).toBe(markers[i]));
		expect(joined).toHaveLength(3);
	});

	it('joins again when the joined glyph meets the one before it', () => {
		// The first two have room. The last two do not, and their one glyph is wider.
		expect(separateClusters([[at(100)], [at(123)]], px, 640)).toHaveLength(2);
		expect(times(separateClusters([[at(100)], [at(123)], [at(130)]], px, 640))).toEqual([
			[100, 123, 130]
		]);
	});

	it('counts where a glyph is held in from either end', () => {
		// 25 px apart, but the glyph at the end is moved 12 px toward its neighbour.
		expect(separateClusters([[at(0)], [at(25)]], px, 640)).toHaveLength(1);
		expect(separateClusters([[at(615)], [at(640)]], px, 640)).toHaveLength(1);
		expect(separateClusters([[at(315)], [at(340)]], px, 640)).toHaveLength(2);
	});

	it.each([
		[278, 4],
		[640, 9],
		[1200, 18]
	])('leaves a dense run at %i px apart, inside the track and in at least %i glyphs', (width, least) => {
		const markers = Array.from({ length: 200 }, (_, i) => at(i * 3));
		const xOf = (t: number) => (t / 600) * width;
		const out = separateClusters(
			clusterMarkers(markers, (m) => xOf(m.videoTimeS)),
			xOf,
			width
		);
		expect(out.length).toBeGreaterThanOrEqual(least);
		expect(out.flat()).toEqual(markers);
		let end = EDGE_PX - GAP_PX;
		for (const cluster of out) {
			const half = (glyphUnits(cluster.length) * LANE_UNIT_PX) / 2;
			const inset = half + EDGE_PX;
			const centre = Math.max(inset, Math.min(xOf(clusterCentre(cluster)), width - inset));
			expect(centre - half).toBeGreaterThanOrEqual(end + GAP_PX);
			end = centre + half;
		}
		expect(end).toBeLessThanOrEqual(width - EDGE_PX);
	});

	it('has nothing to do with no clusters', () => {
		expect(separateClusters([], px, 640)).toEqual([]);
	});
});

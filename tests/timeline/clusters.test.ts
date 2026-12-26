import { describe, expect, it } from 'vitest';
import {
	ASSUMED_TRACK_WIDTH_PX,
	CLUSTER_PX,
	clusterCentre,
	clusterGlyph,
	clusterMarkers,
	groupMarkers,
	leadMarker,
	MARKER_PRIORITY,
	markerRank
} from '../../src/lib/timeline/clusters.js';
import type { TimelineMarker } from '../../src/lib/timeline/types.js';

/**
 * Clustering decides what the timeline looks like around a teamfight, which
 * is the part of a VOD anyone actually goes back for.
 */

type Row = TimelineMarker & { id: number };

function marker(videoTimeS: number, kind = 'kill', id = 0): Row {
	return { id, kind, videoTimeS };
}

/** One pixel per second, so the fixtures read as the distances they are. */
const perSecond = (m: TimelineMarker) => m.videoTimeS;

describe('clusterMarkers', () => {
	it('leaves well-separated markers alone', () => {
		const markers = [marker(0), marker(100), marker(200)];
		expect(clusterMarkers(markers, perSecond, 10)).toEqual([
			[markers[0]],
			[markers[1]],
			[markers[2]]
		]);
	});

	it('collapses markers closer than the threshold', () => {
		const markers = [marker(0), marker(5), marker(9)];
		const clusters = clusterMarkers(markers, perSecond, 10);
		expect(clusters).toHaveLength(1);
		expect(clusters[0]).toHaveLength(3);
	});

	it('includes a marker exactly at the threshold', () => {
		expect(clusterMarkers([marker(0), marker(10)], perSecond, 10)).toHaveLength(1);
		expect(clusterMarkers([marker(0), marker(10.01)], perSecond, 10)).toHaveLength(2);
	});

	it('measures from where the cluster started, not from the previous marker', () => {
		// The property that stops a dense run chaining into one cluster spanning
		// the whole track. Each marker is 6 apart, so a previous-marker
		// comparison would swallow all four; against the cluster's own origin,
		// 12 and 18 start new ones.
		const markers = [marker(0), marker(6), marker(12), marker(18)];
		const clusters = clusterMarkers(markers, perSecond, 10);
		expect(clusters.map((c) => c.length)).toEqual([2, 2]);
	});

	it('returns nothing for no markers', () => {
		expect(clusterMarkers([], perSecond, 10)).toEqual([]);
	});

	it('calls the position function once per marker', () => {
		let calls = 0;
		const counted = (m: TimelineMarker) => {
			calls += 1;
			return m.videoTimeS;
		};
		clusterMarkers([marker(0), marker(5), marker(100)], counted, 10);
		expect(calls).toBe(3);
	});

	it('assumes a track width until one is measured', () => {
		expect(ASSUMED_TRACK_WIDTH_PX).toBe(640);
	});

	it('defaults to the shipped threshold', () => {
		// Guards against the default drifting away from the constant the comment
		// in `clusters.ts` argues for.
		expect(clusterMarkers([marker(0), marker(CLUSTER_PX - 1)], perSecond)).toHaveLength(1);
		expect(clusterMarkers([marker(0), marker(CLUSTER_PX + 1)], perSecond)).toHaveLength(2);
	});

	it("hands back the caller's own objects, with their own fields", () => {
		const markers = [marker(0, 'kill', 7), marker(100, 'death', 8)];
		const clusters = clusterMarkers(markers, perSecond, 10);
		expect(clusters[0]![0]).toBe(markers[0]);
		expect(clusters[1]![0]).toBe(markers[1]);
		// `id` is read with no cast: the row type survives.
		expect(clusters.map((c) => c[0]!.id)).toEqual([7, 8]);
	});
});

describe('markerRank', () => {
	it('orders by the priority list', () => {
		expect(markerRank('multikill')).toBeLessThan(markerRank('kill'));
		expect(markerRank('kill')).toBeLessThan(markerRank('assist'));
	});

	it('sorts an unknown kind last rather than first', () => {
		// `kind` is free text. An unrecognised value must not win a cluster
		// and hide the death that is actually in it.
		expect(markerRank('something_new')).toBe(MARKER_PRIORITY.length);
		expect(markerRank('something_new')).toBeGreaterThan(markerRank('assist'));
	});
});

describe('leadMarker', () => {
	it('picks the highest-priority marker in the cluster', () => {
		const cluster = [marker(0, 'assist'), marker(1, 'death'), marker(2, 'turret')];
		expect(leadMarker(cluster).kind).toBe('death');
	});

	it('does not reorder the cluster it was given', () => {
		// Load-bearing: the glyph's position comes from `cluster[0]`, so sorting
		// in place would move it to whichever marker happened to win the icon.
		const cluster = [marker(0, 'assist'), marker(1, 'death')];
		leadMarker(cluster);
		expect(cluster[0]?.kind).toBe('assist');
	});

	it('handles a cluster of one', () => {
		expect(leadMarker([marker(5, 'turret')]).kind).toBe('turret');
	});

	it('falls back to the first when nothing is recognised', () => {
		const cluster = [marker(0, 'a'), marker(1, 'b')];
		expect(leadMarker(cluster).kind).toBe('a');
	});

	it("returns the caller's own object, with its own fields", () => {
		const cluster = [marker(0, 'assist', 3), marker(1, 'death', 4)];
		const lead = leadMarker(cluster);
		expect(lead).toBe(cluster[1]);
		expect(lead.id).toBe(4);
	});
});

describe('clusterCentre', () => {
	it('is the mean video time', () => {
		expect(clusterCentre([marker(10), marker(20), marker(30)])).toBe(20);
	});

	it("is the marker's own time for a cluster of one", () => {
		expect(clusterCentre([marker(42)])).toBe(42);
	});
});

describe('groupMarkers', () => {
	it('groups repeated events with the same text and owner at their first appearance', () => {
		const g1: Row = { id: 1, kind: 'voidgrubs', videoTimeS: 505, ours: false };
		const k1: Row = { id: 2, kind: 'kill', videoTimeS: 510, payload: { victim: 'Zed' } };
		const g2: Row = { id: 3, kind: 'voidgrubs', videoTimeS: 514, ours: false };
		const g3: Row = { id: 4, kind: 'voidgrubs', videoTimeS: 523, ours: false };
		const input = [g1, k1, g2, g3];
		const snapshot = [...input];

		const rows = groupMarkers(input);
		expect(input).toEqual(snapshot);
		expect(rows).toHaveLength(2);
		expect(rows[0]).toEqual({ label: 'Lost Voidgrubs', ours: false, markers: [g1, g2, g3] });
		expect(rows[1]).toEqual({ label: 'Killed Zed', ours: true, markers: [k1] });
		// Caller's own objects are preserved.
		expect(rows[0]!.markers[0]).toBe(g1);
		expect(rows[0]!.markers[1]).toBe(g2);
		expect(rows[0]!.markers[2]).toBe(g3);
		expect(rows[0]!.markers[2]!.id).toBe(4);
	});

	it('keeps rows apart when the text matches but the owner differs', () => {
		const a: Row = { id: 1, kind: 'dragon', videoTimeS: 10, label: 'Objective', ours: true };
		const b: Row = { id: 2, kind: 'dragon', videoTimeS: 12, label: 'Objective', ours: false };
		const c: Row = { id: 3, kind: 'dragon', videoTimeS: 14, label: 'Objective', ours: 'unknown' };

		const rows = groupMarkers([a, b, c]);
		expect(rows.map((r) => ({ label: r.label, ours: r.ours, ids: r.markers.map((m) => m.id) }))).toEqual([
			{ label: 'Objective', ours: true, ids: [1] },
			{ label: 'Objective', ours: false, ids: [2] },
			{ label: 'Objective', ours: 'unknown', ids: [3] }
		]);
	});

	it('preserves first-appearance order across interleaved rows', () => {
		const a1 = marker(1, 'turret', 1);
		const b1 = marker(2, 'death', 2);
		const a2 = marker(3, 'turret', 3);
		const c1 = marker(4, 'baron', 4);
		const b2 = marker(5, 'death', 5);

		const rows = groupMarkers([a1, b1, a2, c1, b2]);
		expect(rows.map((r) => r.markers.map((m) => m.id))).toEqual([[1, 3], [2, 5], [4]]);
	});
});

describe('clusterGlyph', () => {
	const grubLost = (t: number): TimelineMarker => ({ kind: 'voidgrubs', videoTimeS: t, ours: false });
	const drakeOurs = (t: number): TimelineMarker => ({ kind: 'dragon', videoTimeS: t, ours: true });

	it('uses team-red and the highest-priority enemy icon when the enemy has more events', () => {
		expect(
			clusterGlyph([grubLost(505), drakeOurs(510), grubLost(514), grubLost(523)], 'blue')
		).toEqual({ icon: 'bug', tint: 'team-red' });
	});

	it('uses team-blue and the highest-priority own icon when we have more events', () => {
		expect(
			clusterGlyph(
				[
					{ kind: 'death', videoTimeS: 10 },
					{ kind: 'turret', videoTimeS: 11, ours: true },
					{ kind: 'kill', videoTimeS: 12 }
				],
				'red'
			)
		).toEqual({ icon: 'swords', tint: 'team-blue' });
	});

	it('uses text-2 and today’s lead icon when the counts are tied', () => {
		expect(
			clusterGlyph(
				[
					{ kind: 'turret', videoTimeS: 60, ours: true },
					{ kind: 'dragon', videoTimeS: 61, ours: false }
				],
				'blue'
			)
		).toEqual({ icon: 'flame', tint: 'text-2' });
	});

	it('ignores unknown and unrecognised markers when counting sides', () => {
		expect(
			clusterGlyph(
				[
					{ kind: 'dragon', videoTimeS: 10, ours: 'unknown' },
					{ kind: 'dragon', videoTimeS: 11, ours: 'unknown' },
					{ kind: 'from_the_future', videoTimeS: 12 },
					{ kind: 'voidgrubs', videoTimeS: 13, ours: true }
				],
				'blue'
			)
		).toEqual({ icon: 'bug', tint: 'team-blue' });
	});

	it('keeps the existing rule when neither side is counted or side is null', () => {
		expect(
			clusterGlyph(
				[
					{ kind: 'dragon', videoTimeS: 10, ours: 'unknown' },
					{ kind: 'turret', videoTimeS: 11, ours: 'unknown' }
				],
				'blue'
			)
		).toEqual({ icon: 'flame', tint: 'text-2' });

		expect(clusterGlyph([{ kind: 'from_the_future', videoTimeS: 10 }], 'blue')).toEqual({
			icon: 'circle-dot',
			tint: 'muted'
		});

		expect(clusterGlyph([grubLost(10), grubLost(11), drakeOurs(12)], null)).toEqual({
			icon: 'flame',
			tint: 'text-2'
		});
	});

	it('stays text-2 for a cluster of unknown markers even when takenBy is set', () => {
		for (const side of ['blue', 'red', null] as const) {
			expect(
				clusterGlyph(
					[
						{ kind: 'dragon', videoTimeS: 10, ours: 'unknown', takenBy: 'blue' },
						{ kind: 'turret', videoTimeS: 11, ours: 'unknown', takenBy: 'blue' }
					],
					side
				),
				String(side)
			).toEqual({ icon: 'flame', tint: 'text-2' });
		}
	});

	it('matches single-marker behaviour', () => {
		expect(clusterGlyph([drakeOurs(10)], 'blue')).toEqual({ icon: 'flame', tint: 'team-blue' });
		expect(clusterGlyph([grubLost(10)], 'red')).toEqual({ icon: 'bug', tint: 'team-red' });
		expect(clusterGlyph([{ kind: 'baron', videoTimeS: 10, ours: 'unknown' }], 'blue')).toEqual({
			icon: 'crown',
			tint: 'text-2'
		});
	});
});

import { describe, expect, it } from 'vitest';
import { DEADBAND_S, isDeath, nextMarker } from '../../src/lib/timeline/navigate.js';
import type { TimelineMarker } from '../../src/lib/timeline/types.js';

type Row = TimelineMarker & { id: number };

const at = (videoTimeS: number, kind = 'kill'): Row => ({ id: videoTimeS, kind, videoTimeS });

/**
 * `[`, `]`, `d` and `D` are the only marker navigation available in
 * fullscreen, where the rich timeline is not rendered. So this is the whole of
 * that affordance.
 */

const markers = [at(10), at(20), at(30)];

describe('nextMarker', () => {
	it('finds the next one forward', () => {
		expect(nextMarker(markers, 15, 1)?.videoTimeS).toBe(20);
	});

	it('finds the previous one back', () => {
		expect(nextMarker(markers, 25, -1)?.videoTimeS).toBe(20);
	});

	it('advances rather than re-selecting the one you are sitting on', () => {
		// The deadband. Without it, "next" from exactly on a marker picks the same
		// one and nothing appears to happen.
		expect(nextMarker(markers, 20, 1)?.videoTimeS).toBe(30);
		expect(nextMarker(markers, 20, -1)?.videoTimeS).toBe(10);
	});

	it('treats anything inside the deadband as being on the marker', () => {
		expect(nextMarker(markers, 20 + DEADBAND_S / 2, 1)?.videoTimeS).toBe(30);
		expect(nextMarker(markers, 20 - DEADBAND_S / 2, -1)?.videoTimeS).toBe(10);
	});

	it('wraps at both ends', () => {
		// A key that stops working at the edge reads as broken, and there is
		// nothing else it could usefully do.
		expect(nextMarker(markers, 999, 1)?.videoTimeS).toBe(10);
		expect(nextMarker(markers, 0, -1)?.videoTimeS).toBe(30);
	});

	it('is null when there are no markers', () => {
		expect(nextMarker([], 0, 1)).toBeNull();
	});

	it('filters before it navigates', () => {
		// `d` and `D` jump between deaths, which is the one thing people scrub a
		// VOD for most.
		const mixed = [at(10, 'kill'), at(20, 'death'), at(30, 'kill'), at(40, 'death')];
		const isDeathRow = (m: Row) => m.kind === 'death';
		expect(nextMarker(mixed, 0, 1, isDeathRow)?.videoTimeS).toBe(20);
		expect(nextMarker(mixed, 25, 1, isDeathRow)?.videoTimeS).toBe(40);
	});

	it('is null when the filter matches nothing', () => {
		// A game with no deaths: `d` should do nothing rather than seek to 0.
		expect(nextMarker(markers, 0, 1, (m) => m.kind === 'death')).toBeNull();
	});

	it('wraps within the filtered set, not the whole list', () => {
		const mixed = [at(10, 'kill'), at(20, 'death'), at(30, 'kill')];
		expect(nextMarker(mixed, 999, 1, (m) => m.kind === 'death')?.videoTimeS).toBe(20);
	});

	it("returns the caller's own object, with its own fields", () => {
		const found = nextMarker(markers, 15, 1);
		expect(found).toBe(markers[1]);
		expect(found?.id).toBe(20);
		const back = nextMarker(markers, 25, -1);
		expect(back).toBe(markers[1]);
		expect(back?.id).toBe(20);
	});
});

describe('isDeath', () => {
	it('is true for a death and nothing else', () => {
		expect(isDeath(at(1, 'death'))).toBe(true);
		expect(isDeath(at(1, 'kill'))).toBe(false);
	});

	it('picks the deaths out for nextMarker', () => {
		const list = [at(10, 'death'), at(20, 'kill'), at(30, 'death')];
		expect(nextMarker(list, 10, 1, isDeath)?.videoTimeS).toBe(30);
	});
});

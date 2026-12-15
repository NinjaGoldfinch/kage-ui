import { describe, expect, it } from 'vitest';
import {
	clamp,
	displayTime,
	END_SLACK_S,
	LEAD_IN_S,
	MAX_TAIL_CLIP_S,
	parkedAtEnd,
	pastWindowEnd,
	pointerTime,
	seekTarget,
	viewingWindow,
	windowFraction
} from '../../src/lib/timeline/window.js';

/**
 * The viewing window is what every seek is clamped to and what the ruler
 * reads 0:00 at, so getting it wrong shows up as a player that opens on the
 * wrong frame or a timeline whose positions mean nothing.
 */

describe('viewingWindow', () => {
	it('keeps a lead-in in front of the game', () => {
		const w = viewingWindow(30, 600, 660);
		expect(w.start).toBe(30 - LEAD_IN_S);
	});

	it('never starts before the file does', () => {
		// A game starting inside the lead-in must not produce a negative start.
		expect(viewingWindow(0.5, 600, 660).start).toBe(0);
	});

	it('clips the post-game tail', () => {
		const w = viewingWindow(30, 600, 640);
		expect(w.end).toBe(600);
		expect(w.span).toBe(600 - (30 - LEAD_IN_S));
	});

	it('falls back to the end of the file when there is nothing to measure', () => {
		// No samples. The whole file is the window rather than a guess.
		expect(viewingWindow(0, null, 660).end).toBe(660);
	});

	it('falls back to the end of the file when the tail is already short', () => {
		expect(viewingWindow(30, 660, 660).end).toBe(660);
	});

	it('refuses to clip a gap too large to be a post-game tail', () => {
		// A stretch where the game's data answered with something unparseable
		// keeps recording and produces no samples, so real gameplay sits after
		// the last one. Cutting there would hide the game.
		const fileEnd = 600 + MAX_TAIL_CLIP_S + 1;
		expect(viewingWindow(30, 600, fileEnd).end).toBe(fileEnd);
	});

	it('clips a gap exactly at the limit', () => {
		const fileEnd = 600 + MAX_TAIL_CLIP_S;
		expect(viewingWindow(30, 600, fileEnd).end).toBe(600);
	});

	it('never ends before it starts', () => {
		// A measured end earlier than the lead-in would otherwise give a negative
		// span, and every fraction derived from it would be nonsense. The tail
		// has to be short enough to be clipped at all, or the guard above returns
		// the end of the file and the question never arises.
		const w = viewingWindow(300, 290, 300);
		expect(w.end).toBe(w.start);
		expect(w.span).toBe(0);
	});

	it('is empty for a duration that is not a number yet', () => {
		// `video.duration` is NaN until metadata loads. Passing that through
		// would make every derived number NaN, silently.
		expect(viewingWindow(30, 600, Number.NaN)).toEqual({ start: 0, end: 0, span: 0 });
		expect(viewingWindow(30, 600, Number.POSITIVE_INFINITY).span).toBe(0);
		expect(viewingWindow(30, 600, 0).span).toBe(0);
	});
});

describe('displayTime', () => {
	it("reads zero at the window's start", () => {
		const w = viewingWindow(30, 600, 660);
		expect(displayTime(w.start, w)).toBe(0);
	});

	it('never goes negative inside the skipped lead', () => {
		const w = viewingWindow(30, 600, 660);
		expect(displayTime(0, w)).toBe(0);
	});
});

describe('windowFraction', () => {
	it('runs 0 to 1 across the window', () => {
		const w = viewingWindow(1, 101, 101);
		expect(windowFraction(w.start, w)).toBe(0);
		expect(windowFraction(w.end, w)).toBe(1);
		expect(windowFraction(w.start + w.span / 2, w)).toBeCloseTo(0.5);
	});

	it('clamps outside the window', () => {
		// A marker the window excludes is drawn at the edge rather than outside
		// the track.
		const w = viewingWindow(30, 600, 660);
		expect(windowFraction(0, w)).toBe(0);
		expect(windowFraction(10_000, w)).toBe(1);
	});

	it('is zero rather than NaN for an empty window', () => {
		expect(windowFraction(42, { start: 0, end: 0, span: 0 })).toBe(0);
	});
});

describe('clamp', () => {
	it('bounds on both sides and passes the middle through', () => {
		expect(clamp(-1, 0, 10)).toBe(0);
		expect(clamp(11, 0, 10)).toBe(10);
		expect(clamp(5, 0, 10)).toBe(5);
	});
});

describe('seekTarget', () => {
	const window = { start: 10, end: 110, span: 100 };

	it('clamps into the window at both ends', () => {
		expect(seekTarget(5, window)).toBe(10);
		expect(seekTarget(50, window)).toBe(50);
		expect(seekTarget(500, window)).toBe(110);
	});

	it('has nowhere to land in an empty window', () => {
		// Clamping into it would seek to 0 rather than do nothing.
		expect(seekTarget(50, { start: 0, end: 0, span: 0 })).toBeNull();
	});
});

describe('pointerTime', () => {
	const window = { start: 10, end: 110, span: 100 };
	const rect = { left: 100, width: 200 };

	it('maps a pointer along the track onto the window', () => {
		expect(pointerTime(100, rect, window)).toBe(10);
		expect(pointerTime(200, rect, window)).toBe(60);
		expect(pointerTime(300, rect, window)).toBe(110);
	});

	it('holds at the ends for a pointer off the track', () => {
		expect(pointerTime(-50, rect, window)).toBe(10);
		expect(pointerTime(900, rect, window)).toBe(110);
	});

	it('is null for a track with no width', () => {
		expect(pointerTime(100, { left: 0, width: 0 }, window)).toBeNull();
	});
});

describe('pastWindowEnd', () => {
	const clipped = { start: 0, end: 100, span: 100 };

	it('is true at and past a clipped end', () => {
		expect(pastWindowEnd(99.9, 120, clipped)).toBe(false);
		expect(pastWindowEnd(100, 120, clipped)).toBe(true);
		expect(pastWindowEnd(105, 120, clipped)).toBe(true);
	});

	it('is false while the duration is not known', () => {
		expect(pastWindowEnd(105, Number.NaN, clipped)).toBe(false);
		expect(pastWindowEnd(105, Number.POSITIVE_INFINITY, clipped)).toBe(false);
	});

	it('is false for a window that is not clipped', () => {
		// The end of the file is the end of the video; the element stops itself.
		expect(pastWindowEnd(120, 120, { start: 0, end: 120, span: 120 })).toBe(false);
	});
});

describe('parkedAtEnd', () => {
	const window = { start: 0, end: 100, span: 100 };

	it('is true within the slack of the end', () => {
		expect(parkedAtEnd(100 - END_SLACK_S, window)).toBe(true);
		expect(parkedAtEnd(100, window)).toBe(true);
		expect(parkedAtEnd(99.9, window)).toBe(false);
	});

	it('is false for an empty window', () => {
		expect(parkedAtEnd(0, { start: 0, end: 0, span: 0 })).toBe(false);
	});
});

import { describe, expect, it } from 'vitest';
import {
	formatClock,
	formatSigned,
	formatSignedGold,
	formatTime
} from '../../src/lib/timeline/format.js';

describe('clock formatting', () => {
	it('formatTime never grows an hours field', () => {
		expect(formatTime(0)).toBe('0:00');
		expect(formatTime(65)).toBe('1:05');
		// 90 minutes as minutes, deliberately: this is a position within a VOD.
		expect(formatTime(5400)).toBe('90:00');
	});

	it('formatClock adds hours only when there are some', () => {
		expect(formatClock(1934)).toBe('32:14');
		expect(formatClock(3661)).toBe('1:01:01');
	});

	it('truncates rather than rounds, so a game never gains a second', () => {
		expect(formatClock(59.9)).toBe('0:59');
		expect(formatTime(119.9)).toBe('1:59');
	});
});

describe('formatSigned', () => {
	it('keeps the sign visible on a positive number', () => {
		expect(formatSigned(12.4)).toBe('+12');
		expect(formatSigned(-12.4)).toBe('-12');
		expect(formatSigned(0)).toBe('0');
	});
});

describe('formatSignedGold', () => {
	it('abbreviates thousands', () => {
		expect(formatSignedGold(2500)).toBe('+2.5k');
		expect(formatSignedGold(-2500)).toBe('-2.5k');
	});

	it('leaves small numbers alone', () => {
		expect(formatSignedGold(430)).toBe('+430');
		expect(formatSignedGold(0)).toBe('0');
	});
});

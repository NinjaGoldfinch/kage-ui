import { describe, expect, it } from 'vitest';
import {
	PLAYER_FEATURES,
	type FeatureMark,
	type PlayerFeature,
	type PlayerFeatureMarks
} from '../src/lib/index.js';

const EXPECTED_IDS = [
	'timeline',
	'event-dots',
	'event-list',
	'event-filter',
	'event-bursts',
	'event-jumps',
	'key-help',
	'scoreboard',
	'playback-speed',
	'hiding-controls',
	'opens-at-game',
	'volume-memory',
	'loading-sign',
	'link-to-moment',
	'theatre-mode',
	'timed-notes',
	'audio-tracks'
] as const;

describe('PLAYER_FEATURES', () => {
	it('names exactly the 17 player-page features', () => {
		expect(Object.keys(PLAYER_FEATURES)).toEqual(EXPECTED_IDS);
	});

	it('gives every feature a single non-empty plain line', () => {
		for (const [id, line] of Object.entries(PLAYER_FEATURES)) {
			expect(line.trim().length, `${id} line is empty`).toBeGreaterThan(0);
			expect(line, `${id} line has a line break`).not.toMatch(/[\r\n]/);
		}
	});
});

// Type cases below are checked by `svelte-check` (vitest strips types).
// An unused `@ts-expect-error` is itself an error, so each failing case
// proves the type rejects it.

const sampleId: PlayerFeature = 'timeline';
const sampleMark: FeatureMark = 'on';
void sampleId;
void sampleMark;

const FULL = {
	timeline: 'on',
	'event-dots': 'on',
	'event-list': 'not built',
	'event-filter': { off: 'Planned for a later release' },
	'event-bursts': 'on',
	'event-jumps': 'on',
	'key-help': 'not built',
	scoreboard: 'on',
	'playback-speed': 'on',
	'hiding-controls': 'on',
	'opens-at-game': { off: 'Starts at recording start' },
	'volume-memory': 'on',
	'loading-sign': 'on',
	'link-to-moment': 'not built',
	'theatre-mode': 'on',
	'timed-notes': 'not built',
	'audio-tracks': 'on'
} satisfies PlayerFeatureMarks;

// Missing id: must fail without a directive.
const missing: Omit<PlayerFeatureMarks, 'timeline'> = FULL;
// @ts-expect-error: missing feature id must fail
missing satisfies PlayerFeatureMarks;

// Unknown id: a complete literal (no spread, so excess property checking runs).
({
	timeline: 'on',
	'event-dots': 'on',
	'event-list': 'not built',
	'event-filter': { off: 'Planned for a later release' },
	'event-bursts': 'on',
	'event-jumps': 'on',
	'key-help': 'not built',
	scoreboard: 'on',
	'playback-speed': 'on',
	'hiding-controls': 'on',
	'opens-at-game': { off: 'Starts at recording start' },
	'volume-memory': 'on',
	'loading-sign': 'on',
	'link-to-moment': 'not built',
	'theatre-mode': 'on',
	'timed-notes': 'not built',
	'audio-tracks': 'on',
	// @ts-expect-error: unknown feature id must fail
	'unknown-feature': 'on'
}) satisfies PlayerFeatureMarks;

// `off` without a reason: each must fail on its own.
// @ts-expect-error: bare 'off' string must fail
({ ...FULL, timeline: 'off' }) satisfies PlayerFeatureMarks;
// @ts-expect-error: empty object must fail
({ ...FULL, timeline: {} }) satisfies PlayerFeatureMarks;
// @ts-expect-error: undefined off reason must fail
({ ...FULL, timeline: { off: undefined } }) satisfies PlayerFeatureMarks;

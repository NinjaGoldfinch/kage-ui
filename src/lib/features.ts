/**
 * Every feature of the player page, by id, and the mark an app writes for each.
 *
 * **Names live here; marks live in the apps.** Each app writes one object
 * literal ending in `satisfies PlayerFeatureMarks`, so adding, renaming or
 * removing an id fails an app's type check until it updates its marks.
 */

export const PLAYER_FEATURES = {
	timeline: 'The match drawn along the recording, with its events and the advantage graph',
	'event-dots': 'A dot on the seek bar for each event',
	'event-list': 'The events as a list that follows the video, each one a press away',
	'event-filter': 'Choose which kinds of event are shown',
	'event-bursts': 'A run of the same event is one row in the event list',
	'event-jumps': 'Keys that go to the next or previous event or death',
	'key-help': 'A list of the keys the player answers to',
	scoreboard: 'The players of the match with their scores',
	'playback-speed': 'Play faster or slower',
	'hiding-controls': 'The controls hide while the video plays and nothing is touched',
	'opens-at-game': 'The video opens where the game starts, not where the recording does',
	'volume-memory': 'The volume and mute state are kept for next time',
	'loading-sign': 'A sign that the video is loading or has stalled',
	'link-to-moment': 'A link that opens the video at a chosen time',
	'theatre-mode': 'A wider video without going fullscreen',
	'timed-notes': 'Notes written at a time in the video',
	'audio-tracks': 'Choose which audio track is heard'
} as const;

/** One player-page feature id. */
export type PlayerFeature = keyof typeof PLAYER_FEATURES;

/**
 * How an app marks a feature: present (`'on'`), unimplemented (`'not built'`),
 * or intentionally turned off with `{ off: reason }`, where the string is the reason.
 */
export type FeatureMark = 'on' | 'not built' | { off: string };

/** Every feature marked, and no unknown id. */
export type PlayerFeatureMarks = Record<PlayerFeature, FeatureMark>;

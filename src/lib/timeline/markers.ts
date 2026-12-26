/**
 * What a marker looks like, and what it says.
 *
 * `MARKER_PRIORITY`, which decides whose icon a *cluster* shows, is in
 * `clusters.ts` with the clustering that needs it.
 */

import type { Side, TimelineMarker } from './types.js';

/** A lucide icon, by the name `ReviewIcon` maps to a component. */
export type IconKey =
	| 'swords'
	| 'skull'
	| 'handshake'
	| 'flame'
	| 'crown'
	| 'eye'
	| 'bug'
	| 'castle'
	| 'gem'
	| 'star'
	| 'zap'
	| 'droplet'
	| 'circle-dot'
	| 'pin'
	| 'pencil'
	| 'x'
	| 'check'
	| 'circle-question-mark'
	| 'lightbulb';

/**
 * A colour, by the name of its ninja-design token. Never a colour itself:
 * `tints.ts` holds the one table from a name to its `var()`.
 */
export type TintKey = 'team-blue' | 'team-red' | 'text-2' | 'muted';

export interface MarkerStyle {
	icon: IconKey;
	label: string;
	/**
	 * Whose way the marker went: the marker's own `ours` when it gives one,
	 * otherwise the kind's answer, where every kind but a death is ours.
	 * `'unknown'` is a known kind whose owner the app cannot say. Null is a kind
	 * this build has no entry for.
	 */
	ours: boolean | 'unknown' | null;
}

export const MARKER_STYLE: Record<string, MarkerStyle> = {
	kill: { icon: 'swords', label: 'Kill', ours: true },
	death: { icon: 'skull', label: 'Death', ours: false },
	assist: { icon: 'handshake', label: 'Assist', ours: true },
	dragon: { icon: 'flame', label: 'Dragon', ours: true },
	baron: { icon: 'crown', label: 'Baron', ours: true },
	herald: { icon: 'eye', label: 'Herald', ours: true },
	voidgrubs: { icon: 'bug', label: 'Voidgrubs', ours: true },
	turret: { icon: 'castle', label: 'Turret', ours: true },
	inhibitor: { icon: 'gem', label: 'Inhibitor', ours: true },
	ace: { icon: 'star', label: 'Ace', ours: true },
	multikill: { icon: 'zap', label: 'Multikill', ours: true },
	first_blood: { icon: 'droplet', label: 'First Blood', ours: true },
	// The two kinds the web app's match timeline yields and the recorder never
	// writes. They share an icon with `assist` and `baron`, which `ReviewIcon`
	// already maps.
	takedown: { icon: 'handshake', label: 'Takedown', ours: true },
	epic: { icon: 'crown', label: 'Epic monster', ours: true }
};

/**
 * A kind with no entry still gets an icon.
 *
 * `kind` is free text and a newer build can write one this one has never
 * heard of; a marker that vanished would be worse than a muted dot.
 *
 * The marker's own `ours` replaces a known kind's, in a new object so the
 * table is never written to.
 */
export function markerStyle(marker: TimelineMarker): MarkerStyle {
	const style = MARKER_STYLE[marker.kind];
	if (style === undefined) return { icon: 'circle-dot', label: marker.kind, ours: null };
	return marker.ours === undefined ? style : { ...style, ours: marker.ours };
}

/**
 * The token a marker is tinted with.
 *
 * What went our way is `team-blue` and what went the enemy's is `team-red`,
 * whichever side of the map we played, as the graph's two halves are. With
 * `ours` `'unknown'`, or no side known, a known kind is `text-2`, and the icon
 * alone tells kinds apart. A kind this build does not know is always `muted`.
 *
 * For list and tooltip rows, `markerRowTint` makes the one exception: an
 * `'unknown'` marker with `takenBy` takes that map side's colour.
 */
export function markerTint(style: MarkerStyle, side: Side | null): TintKey {
	if (style.ours === null) return 'muted';
	// Before the truthiness test: the string `'unknown'` is truthy.
	if (side === null || style.ours === 'unknown') return 'text-2';
	return style.ours ? 'team-blue' : 'team-red';
}

/**
 * The token a marker's row is tinted with in a tooltip or an app's own event
 * list.
 *
 * Here, and only here, the colour means the map's side: when `ours` resolves
 * to `'unknown'` and `takenBy` is `'blue'` or `'red'`, the row gets `team-blue`
 * or `team-red` to match the `"Blue side: …"` / `"Red side: …"` text, even
 * when the viewer's `side` is null. Every other case stays `markerTint`.
 */
export function markerRowTint(marker: TimelineMarker, side: Side | null): TintKey {
	const style = markerStyle(marker);
	if (style.ours === 'unknown') {
		if (marker.takenBy === 'blue') return 'team-blue';
		if (marker.takenBy === 'red') return 'team-red';
	}
	return markerTint(style, side);
}

/**
 * Only ever appended when the flag is explicitly true.
 *
 * It is absent on every marker recorded before steals were captured, and
 * `undefined` is not "it wasn't stolen", it is "nobody asked".
 */
function stolen(payload: Readonly<Record<string, unknown>>): string {
	return payload.stolen === true ? ' (stolen)' : '';
}

/**
 * 2 through 5 have names everyone uses; anything beyond that is either a
 * pentakill already or a game mode where counting up is the wrong answer.
 */
const MULTIKILL_NAMES: Record<number, string> = {
	2: 'Double Kill',
	3: 'Triple Kill',
	4: 'Quadra Kill',
	5: 'Penta Kill'
};

export function multikillLabel(streak: unknown): string {
	if (typeof streak !== 'number') return 'Multikill';
	return MULTIKILL_NAMES[streak] ?? `${streak}× Multikill`;
}

/**
 * Elemental dragon names by trimmed, lower-cased `payload.dragon_type`.
 *
 * Uses a `Map` rather than a plain object so prototype keys like `'constructor'`
 * never match. Both elemental words (`fire`, `earth`, `water`, `air`) and
 * Riot's drake names (`infernal`, `mountain`, `ocean`, `cloud`) map to the same
 * four labels.
 */
const DRAGON_NAMES: ReadonlyMap<string, string> = new Map([
	['fire', 'Infernal drake'],
	['infernal', 'Infernal drake'],
	['earth', 'Mountain drake'],
	['mountain', 'Mountain drake'],
	['water', 'Ocean drake'],
	['ocean', 'Ocean drake'],
	['air', 'Cloud drake'],
	['cloud', 'Cloud drake'],
	['hextech', 'Hextech drake'],
	['chemtech', 'Chemtech drake']
]);

/**
 * Whether `payload.dragon_type` names the Elder Dragon.
 *
 * Elder usually decides the game, so it keeps its own `"Elder Dragon"` name
 * while the elemental drakes are named by element via `DRAGON_NAMES`.
 */
export function isElder(payload: Readonly<Record<string, unknown>>): boolean {
	const type = payload.dragon_type;
	return typeof type === 'string' && type.trim().toLowerCase() === 'elder';
}

function dragonName(payload: Readonly<Record<string, unknown>>): string {
	if (isElder(payload)) return 'Elder Dragon';
	const type = payload.dragon_type;
	if (typeof type !== 'string') return 'Dragon';
	return DRAGON_NAMES.get(type.trim().toLowerCase()) ?? 'Dragon';
}

function ownerPrefix(m: TimelineMarker): string {
	if (m.ours === false) return 'Lost ';
	if (m.ours === 'unknown') {
		if (m.takenBy === 'blue') return 'Blue side: ';
		if (m.takenBy === 'red') return 'Red side: ';
	}
	return '';
}

/**
 * Kinds still recorded but never drawn: the announcer's lines.
 *
 * A multikill, first blood and an ace are each the same moment as a kill the
 * review already shows, so a row or a glyph for one is a second copy of that
 * kill in a louder voice. They stay in the data, since collecting them costs
 * nothing and a later view might want them; the review leaves them out of the
 * timeline, the events list and `[`/`]` alike, so the three never disagree
 * about what a marker is.
 */
export const HIDDEN_KINDS: ReadonlySet<string> = new Set(['multikill', 'first_blood', 'ace']);

export function isShown(marker: TimelineMarker): boolean {
	return !HIDDEN_KINDS.has(marker.kind);
}

function isPlainObject(v: unknown): v is Readonly<Record<string, unknown>> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * What a marker says.
 *
 * Its own `label` when it has a non-empty one. Otherwise the text is built
 * from `payload`; a missing payload, or one that is not a plain object, reads
 * as an empty one, so a kill says "Killed ?" and never throws.
 */
export function markerLabel(m: TimelineMarker): string {
	if (typeof m.label === 'string' && m.label !== '') return m.label;

	const payload: Readonly<Record<string, unknown>> = isPlainObject(m.payload) ? m.payload : {};
	const str = (key: string) => {
		const v = payload[key];
		return typeof v === 'string' ? v : '?';
	};
	// The champion, not the player: a Riot ID is somebody else's name, and the
	// champion is what was on screen. Recorded beside the name since the kill
	// labels changed, so a marker from before then has only the name, and a
	// turret or a minion has no champion at all; both fall back to the name.
	const who = (key: string) => {
		const champion = payload[`${key}_champion`];
		return typeof champion === 'string' && champion !== '' ? champion : str(key);
	};

	switch (m.kind) {
		// The three that name somebody: who you killed, who killed you, and whose
		// kill you helped with. That champion is the whole content of the marker
		// and it is never yours, so it stays.
		case 'kill':
			return `Killed ${who('victim')}`;
		case 'death':
			return `Killed by ${who('killer')}`;
		case 'assist':
			return `${who('killer')} killed ${who('victim')}`;

		// Objectives and buildings name no player: the player's own champion or
		// team is not what you scrub for. Enemy-taken ones read `"Lost …"`,
		// unknown-owner ones read `"Blue side: …"` / `"Red side: …"` when `takenBy`
		// is known, and dragons take their elemental name when `dragon_type` gives
		// a recognised one.
		case 'dragon':
			return `${ownerPrefix(m)}${dragonName(payload)}${stolen(payload)}`;
		case 'baron':
			return `${ownerPrefix(m)}Baron${stolen(payload)}`;
		case 'herald':
			return `${ownerPrefix(m)}Herald${stolen(payload)}`;
		case 'voidgrubs':
			return `${ownerPrefix(m)}Voidgrubs${stolen(payload)}`;
		case 'turret':
			return `${ownerPrefix(m)}Turret`;
		case 'inhibitor':
			return `${ownerPrefix(m)}Inhibitor`;

		// `Ace` is only recorded when you landed the closing kill, so the acing
		// team was always yours; `FirstBlood` only when you got it. Both suffixes
		// were constants dressed as data.
		case 'ace':
			return 'Ace';
		case 'first_blood':
			return 'First Blood';

		case 'multikill':
			return multikillLabel(payload.kill_streak);
		case 'takedown':
			return 'Takedown';
		case 'epic':
			return `${ownerPrefix(m)}Epic monster`;
		default:
			return m.kind;
	}
}

/**
 * Markers the recording actually contains, and markers it does not.
 *
 * **A crashed recording ends before the game does, and its markers do not
 * know that.** A marker's time is written live and resolved against whatever
 * alignment was known at that moment, falling back to 1:1 when none has been
 * proven yet. Finalising re-resolves every marker against the final
 * alignment. A recording that never reaches that step keeps the provisional
 * times, and some of them name moments past the end of the file.
 *
 * They are kept rather than dropped: the events happened, and for a game
 * that was never finalised they are the only record that they did. What they
 * cannot do is claim a position on a timeline that does not reach them.
 *
 * **The split is also the evidence.** A marker beyond the footage proves the
 * alignment was never resolved, because a resolved one cannot point past the
 * end of its own recording. So nothing needs to read a "was recovered" flag:
 * the condition that hides the marker is the same condition that justifies
 * saying the times are approximate.
 */
export interface MarkerFootage<T extends TimelineMarker = TimelineMarker> {
	/** In the file, and safe to draw and seek to. */
	inside: T[];
	/** Real events the file does not reach. Listed, never drawn. */
	beyond: T[];
}

export function splitByFootage<T extends TimelineMarker>(
	markers: readonly T[],
	durationS: number
): MarkerFootage<T> {
	// An unknown duration is not zero footage: before `loadedmetadata` lands,
	// every marker would be "beyond" and the whole timeline would empty itself
	// for a frame. Treat it as "cannot tell yet" and draw everything.
	if (!Number.isFinite(durationS) || durationS <= 0) {
		return { inside: [...markers], beyond: [] };
	}

	const inside: T[] = [];
	const beyond: T[] = [];
	for (const marker of markers) {
		if (marker.videoTimeS > durationS) beyond.push(marker);
		else inside.push(marker);
	}
	return { inside, beyond };
}

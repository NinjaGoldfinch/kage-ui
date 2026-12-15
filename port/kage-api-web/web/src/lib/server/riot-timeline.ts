// Pure: from riot-proxy's match-v5 timeline body to the events the strip draws, in video
// time. No I/O, no clock. Everything in the body is untrusted; only `{ kind, label,
// videoTimeS }` leaves this module.

import type { ParticipantInfo } from './riot-match.ts';

export type TimelineKind =
	| 'kill'
	| 'death'
	| 'assist'
	| 'takedown'
	| 'dragon'
	| 'baron'
	| 'herald'
	| 'voidgrubs'
	| 'epic'
	| 'turret'
	| 'inhibitor';

export interface TimelineEvent {
	kind: TimelineKind;
	label: string;
	videoTimeS: number;
}

export const MAX_FRAMES = 2000;
export const MAX_EVENTS_LOOKED_AT = 20_000;
export const MAX_KEPT = 300;
export const MAX_LABEL = 64;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const field = (o: Obj, key: string): unknown => (Object.hasOwn(o, key) ? o[key] : undefined);

const MONSTERS = new Map<string, TimelineKind>([
	['DRAGON', 'dragon'],
	['BARON_NASHOR', 'baron'],
	['RIFTHERALD', 'herald'],
	['HORDE', 'voidgrubs']
]);

const DRAGONS = new Map<string, string>([
	['FIRE_DRAGON', 'Infernal drake'],
	['EARTH_DRAGON', 'Mountain drake'],
	['WATER_DRAGON', 'Ocean drake'],
	['AIR_DRAGON', 'Cloud drake'],
	['HEXTECH_DRAGON', 'Hextech drake'],
	['CHEMTECH_DRAGON', 'Chemtech drake'],
	['ELDER_DRAGON', 'Elder dragon']
]);

const MONSTER_NAMES = new Map<TimelineKind, string>([
	['dragon', 'Dragon'],
	['baron', 'Baron Nashor'],
	['herald', 'Rift Herald'],
	['voidgrubs', 'Voidgrubs'],
	['epic', 'Epic monster']
]);

const BUILDINGS = new Map<string, TimelineKind>([
	['TOWER_BUILDING', 'turret'],
	['INHIBITOR_BUILDING', 'inhibitor']
]);

const sideName = (team: unknown): string | null =>
	team === 100 ? 'Blue' : team === 200 ? 'Red' : null;

function pid(v: unknown): number | null {
	return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 10 ? v : null;
}

/**
 * The events to draw. `byId` gives each participant's champion (the name to show, already
 * mapped) and side; `youParticipantId` is the player's own id, or null for "no one" (every
 * champion kill is then a takedown). Bounds come first, then the sort, then the cap.
 */
export function readTimeline(
	timeline: unknown,
	byId: ReadonlyMap<number, ParticipantInfo>,
	offsetMs: number,
	durationS: number,
	youParticipantId: number | null
): TimelineEvent[] {
	if (!Number.isFinite(offsetMs) || !Number.isFinite(durationS)) return [];
	if (!isObj(timeline)) return [];
	const info = field(timeline, 'info');
	if (!isObj(info)) return [];
	const frames = field(info, 'frames');
	if (!Array.isArray(frames)) return [];

	const nameOf = (id: unknown): string => byId.get(pid(id) ?? 0)?.champion ?? 'Unknown';
	const sideOf = (id: unknown): string | null => {
		const side = byId.get(pid(id) ?? 0)?.side;
		return side === 'blue' ? 'Blue' : side === 'red' ? 'Red' : null;
	};
	const isYou = (id: unknown): boolean => youParticipantId !== null && pid(id) === youParticipantId;

	const out: TimelineEvent[] = [];
	let looked = 0;
	for (const frame of frames.slice(0, MAX_FRAMES) as unknown[]) {
		if (!isObj(frame)) continue;
		const events = field(frame, 'events');
		if (!Array.isArray(events)) continue;
		for (const e of events as unknown[]) {
			if (looked++ >= MAX_EVENTS_LOOKED_AT) break;
			if (!isObj(e)) continue;
			const type = field(e, 'type');
			const timestamp = field(e, 'timestamp');
			if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp < 0) continue;
			const videoTimeS = (timestamp - offsetMs) / 1000;
			if (videoTimeS < 0 || videoTimeS > durationS) continue;

			let kind: TimelineKind;
			let label: string;
			if (type === 'CHAMPION_KILL') {
				const killer = field(e, 'killerId');
				const victim = field(e, 'victimId');
				const assists = field(e, 'assistingParticipantIds');
				const assisted = Array.isArray(assists) && assists.some((a: unknown) => isYou(a));
				kind = isYou(killer)
					? 'kill'
					: isYou(victim)
						? 'death'
						: assisted
							? 'assist'
							: 'takedown';
				label =
					killer === 0
						? `${nameOf(victim)} was executed`
						: `${nameOf(killer)} killed ${nameOf(victim)}`;
			} else if (type === 'ELITE_MONSTER_KILL') {
				const monsterType = field(e, 'monsterType');
				kind = (typeof monsterType === 'string' ? MONSTERS.get(monsterType) : undefined) ?? 'epic';
				const sub = field(e, 'monsterSubType');
				const name =
					kind === 'dragon' && typeof sub === 'string' && DRAGONS.has(sub)
						? DRAGONS.get(sub)!
						: MONSTER_NAMES.get(kind)!;
				const side = sideName(field(e, 'killerTeamId')) ?? sideOf(field(e, 'killerId'));
				label = side === null ? name : `${side} side: ${name}`;
			} else if (type === 'BUILDING_KILL') {
				const building = field(e, 'buildingType');
				const found = typeof building === 'string' ? BUILDINGS.get(building) : undefined;
				if (found === undefined) continue;
				kind = found;
				const what = kind === 'turret' ? 'turret' : 'inhibitor';
				// `teamId` owned the building; the killer's side is not used.
				const side = sideName(field(e, 'teamId'));
				label = side === null ? `${what[0]!.toUpperCase()}${what.slice(1)} destroyed` : `${side} side's ${what} destroyed`;
			} else {
				continue;
			}

			out.push({ kind, label: label.slice(0, MAX_LABEL), videoTimeS });
		}
		if (looked >= MAX_EVENTS_LOOKED_AT) break;
	}
	// Array.prototype.sort is stable.
	out.sort((a, b) => a.videoTimeS - b.videoTimeS);
	return out.slice(0, MAX_KEPT);
}

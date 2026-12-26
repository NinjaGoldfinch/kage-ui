import { describe, expect, it } from 'vitest';
import {
	HIDDEN_KINDS,
	isElder,
	isShown,
	MARKER_STYLE,
	markerLabel,
	markerStyle,
	markerTint,
	markerRowTint,
	multikillLabel,
	splitByFootage
} from '../../src/lib/timeline/markers.js';
import type { TimelineMarker } from '../../src/lib/timeline/types.js';

type Payload = Readonly<Record<string, unknown>>;

/** `payload` is spread in only when given: it is absent, never `undefined`. */
const marker = (kind: string, payload?: Payload): TimelineMarker => ({
	kind,
	videoTimeS: 0,
	...(payload === undefined ? {} : { payload })
});

describe('markerLabel', () => {
	describe('the three that name somebody', () => {
		it('names who you killed, who killed you, and whose kill you helped with', () => {
			expect(markerLabel(marker('kill', { victim: 'Zed' }))).toBe('Killed Zed');
			expect(markerLabel(marker('death', { killer: 'Darius' }))).toBe('Killed by Darius');
			expect(markerLabel(marker('assist', { killer: 'Lux', victim: 'Zed' }))).toBe(
				'Lux killed Zed'
			);
		});

		it('names the champion rather than the player when the marker has one', () => {
			expect(markerLabel(marker('kill', { victim: 'EnemyB#NA1', victim_champion: 'Lux' }))).toBe(
				'Killed Lux'
			);
			expect(markerLabel(marker('death', { killer: 'EnemyA#NA1', killer_champion: 'Zed' }))).toBe(
				'Killed by Zed'
			);
			expect(
				markerLabel(
					marker('assist', {
						killer: 'Blitz#NA1',
						killer_champion: 'Garen',
						victim: 'EnemyA#NA1',
						victim_champion: 'Zed'
					})
				)
			).toBe('Garen killed Zed');
		});

		it('falls back to the name where there is no champion', () => {
			// A marker recorded before champions were, and a turret, which is not
			// a player and has none.
			expect(
				markerLabel(marker('death', { killer: 'Turret_T1_C_05_A', killer_champion: null }))
			).toBe('Killed by Turret_T1_C_05_A');
			expect(markerLabel(marker('kill', { victim: 'EnemyB', victim_champion: '' }))).toBe(
				'Killed EnemyB'
			);
		});

		it('shows a question mark rather than undefined for a missing name', () => {
			expect(markerLabel(marker('kill', {}))).toBe('Killed ?');
			expect(markerLabel(marker('kill', { victim: 42 }))).toBe('Killed ?');
		});
	});

	describe('the objectives, which name nobody', () => {
		it('says just the objective', () => {
			// Objectives are only recorded when you took part, so the killer is you
			// or an ally, and printing it told you your own champion's name.
			expect(markerLabel(marker('baron', { killer: 'Ahri' }))).toBe('Baron');
			expect(markerLabel(marker('herald', {}))).toBe('Herald');
			expect(markerLabel(marker('voidgrubs', {}))).toBe('Voidgrubs');
			expect(markerLabel(marker('turret', {}))).toBe('Turret');
			expect(markerLabel(marker('inhibitor', {}))).toBe('Inhibitor');
		});

		it('marks a steal, and only when it was said out loud', () => {
			// `undefined` is not "it wasn't stolen", it is "nobody asked": the flag
			// is absent on every marker recorded before steals were captured.
			expect(markerLabel(marker('baron', { stolen: true }))).toBe('Baron (stolen)');
			expect(markerLabel(marker('baron', { stolen: false }))).toBe('Baron');
			expect(markerLabel(marker('baron', {}))).toBe('Baron');
			expect(markerLabel(marker('baron', { stolen: 'yes' }))).toBe('Baron');
		});

		it('keeps Elder apart from the elemental drakes', () => {
			expect(markerLabel(marker('dragon', { dragon_type: 'Elder' }))).toBe('Elder Dragon');
			expect(markerLabel(marker('dragon', { dragon_type: 'Fire' }))).toBe('Infernal drake');
			expect(markerLabel(marker('dragon', {}))).toBe('Dragon');
		});

		it('combines Elder with a steal', () => {
			expect(markerLabel(marker('dragon', { dragon_type: 'elder', stolen: true }))).toBe(
				'Elder Dragon (stolen)'
			);
		});

		it('names the six elemental drakes in any case and ignores unknown types', () => {
			for (const [raw, want] of [
				['fire', 'Infernal drake'],
				['  FIRE ', 'Infernal drake'],
				['Infernal', 'Infernal drake'],
				['earth', 'Mountain drake'],
				['MOUNTAIN', 'Mountain drake'],
				['water', 'Ocean drake'],
				['ocean', 'Ocean drake'],
				['air', 'Cloud drake'],
				['Cloud', 'Cloud drake'],
				['hextech', 'Hextech drake'],
				['Chemtech', 'Chemtech drake']
			] as const) {
				expect(markerLabel(marker('dragon', { dragon_type: raw })), raw).toBe(want);
			}
			expect(markerLabel(marker('dragon', { dragon_type: 'Elder' }))).toBe('Elder Dragon');
			for (const odd of ['WATER_DRAGON', 'unknown', '', 'constructor', 42, null]) {
				expect(markerLabel(marker('dragon', { dragon_type: odd })), String(odd)).toBe('Dragon');
			}
		});

		it('prefixes objectives and buildings for the enemy or an unknown owner with takenBy', () => {
			const objectives = [
				['dragon', 'Dragon'],
				['baron', 'Baron'],
				['herald', 'Herald'],
				['voidgrubs', 'Voidgrubs'],
				['epic', 'Epic monster'],
				['turret', 'Turret'],
				['inhibitor', 'Inhibitor']
			] as const;

			for (const [kind, name] of objectives) {
				expect(markerLabel({ ...marker(kind), ours: false }), kind).toBe(`Lost ${name}`);
				expect(
					markerLabel({ ...marker(kind), ours: false, takenBy: 'red' }),
					`${kind} false+takenBy`
				).toBe(`Lost ${name}`);
				expect(
					markerLabel({ ...marker(kind), ours: 'unknown', takenBy: 'red' }),
					`${kind} unknown+red`
				).toBe(`Red side: ${name}`);
				expect(
					markerLabel({ ...marker(kind), ours: 'unknown', takenBy: 'blue' }),
					`${kind} unknown+blue`
				).toBe(`Blue side: ${name}`);
				expect(markerLabel({ ...marker(kind), ours: 'unknown' }), `${kind} unknown`).toBe(name);
				expect(
					markerLabel({
						...marker(kind),
						ours: 'unknown',
						takenBy: 'purple' as unknown as 'blue'
					}),
					`${kind} invalid takenBy`
				).toBe(name);
				expect(markerLabel({ ...marker(kind), ours: true, takenBy: 'blue' }), `${kind} true`).toBe(
					name
				);
				expect(markerLabel({ ...marker(kind), takenBy: 'red' }), `${kind} omitted`).toBe(name);
			}
		});

		it('leaves kills, deaths, assists and takedowns unprefixed and combines prefix with stolen and own label', () => {
			expect(markerLabel({ ...marker('kill', { victim: 'Zed' }), ours: false })).toBe('Killed Zed');
			expect(markerLabel({ ...marker('death', { killer: 'Darius' }), ours: false })).toBe(
				'Killed by Darius'
			);
			expect(
				markerLabel({ ...marker('assist', { killer: 'Lux', victim: 'Zed' }), ours: false })
			).toBe('Lux killed Zed');
			expect(markerLabel({ ...marker('takedown'), ours: false })).toBe('Takedown');
			expect(
				markerLabel({ ...marker('takedown'), ours: 'unknown', takenBy: 'blue' })
			).toBe('Takedown');

			expect(
				markerLabel({
					...marker('dragon', { dragon_type: 'water', stolen: true }),
					ours: false
				})
			).toBe('Lost Ocean drake (stolen)');
			expect(
				markerLabel({
					...marker('baron', { stolen: true }),
					ours: 'unknown',
					takenBy: 'blue'
				})
			).toBe('Blue side: Baron (stolen)');
			expect(
				markerLabel({
					...marker('dragon', { dragon_type: 'fire' }),
					ours: false,
					label: 'Custom drake'
				})
			).toBe('Custom drake');
		});
	});

	describe('the ones that were constants dressed as data', () => {
		it('says just Ace and First Blood', () => {
			// `Ace` is only recorded when you landed the closing kill, `FirstBlood`
			// only when you got it, so a "— your team" suffix said nothing.
			expect(markerLabel(marker('ace', { team: 'ORDER' }))).toBe('Ace');
			expect(markerLabel(marker('first_blood', {}))).toBe('First Blood');
		});
	});

	it('names a multikill by its streak', () => {
		expect(markerLabel(marker('multikill', { kill_streak: 3 }))).toBe('Triple Kill');
	});

	it('falls back to the kind for something it has never heard of', () => {
		// `kind` is free text and a newer build can write one this build does
		// not know. A blank label would be worse than the raw word.
		expect(markerLabel(marker('supermassive_objective', {}))).toBe('supermassive_objective');
	});

	it('survives a payload that is not an object', () => {
		const odd = 'not json at all' as unknown as Payload;
		expect(markerLabel(marker('kill', odd))).toBe('Killed ?');
		expect(markerLabel(marker('baron', '{' as unknown as Payload))).toBe('Baron');
	});

	describe('an own label, and a payload that may not be there', () => {
		it('returns the marker own label over its payload', () => {
			const m = {
				...marker('baron', { stolen: true }),
				label: 'Blue side: Baron Nashor'
			};
			expect(() => markerLabel(m)).not.toThrow();
			expect(markerLabel(m)).toBe('Blue side: Baron Nashor');
		});

		it('falls through to the payload when the label is empty', () => {
			const m = { ...marker('kill', { victim: 'Zed' }), label: '' };
			expect(() => markerLabel(m)).not.toThrow();
			expect(markerLabel(m)).toBe('Killed Zed');
		});

		it('reads a payload', () => {
			const m = marker('death', { killer: 'Darius' });
			expect(() => markerLabel(m)).not.toThrow();
			expect(markerLabel(m)).toBe('Killed by Darius');
		});

		it('says the plain thing with no payload at all', () => {
			expect(() => markerLabel(marker('kill'))).not.toThrow();
			expect(markerLabel(marker('kill'))).toBe('Killed ?');
			expect(markerLabel(marker('baron'))).toBe('Baron');
		});

		it('treats an array, a string and null payload as no payload', () => {
			// `null` is the case the recorder's own code would throw on, since it
			// parsed the JSON `null` and then indexed into it.
			for (const odd of [[], ['victim', 'Zed'], 'victim', null]) {
				const kill = marker('kill', odd as unknown as Payload);
				const baron = marker('baron', odd as unknown as Payload);
				expect(() => markerLabel(kill), String(odd)).not.toThrow();
				expect(markerLabel(kill), String(odd)).toBe('Killed ?');
				expect(markerLabel(baron), String(odd)).toBe('Baron');
			}
		});
	});

	describe('the kinds the web app adds', () => {
		it('names a takedown and an epic monster', () => {
			expect(markerLabel(marker('takedown'))).toBe('Takedown');
			expect(markerLabel(marker('epic'))).toBe('Epic monster');
		});
	});
});

describe('multikillLabel', () => {
	it('uses the names everyone uses', () => {
		expect(multikillLabel(2)).toBe('Double Kill');
		expect(multikillLabel(5)).toBe('Penta Kill');
	});

	it('counts up beyond a penta rather than inventing a word', () => {
		// Either a pentakill already, or a game mode where counting up is the
		// wrong answer. Neither has a name worth guessing.
		expect(multikillLabel(7)).toBe('7× Multikill');
	});

	it('falls back when the streak is not a number', () => {
		expect(multikillLabel(undefined)).toBe('Multikill');
		expect(multikillLabel('three')).toBe('Multikill');
	});
});

describe('isElder', () => {
	it('is case- and whitespace-insensitive', () => {
		expect(isElder({ dragon_type: '  ELDER ' })).toBe(true);
		expect(isElder({ dragon_type: 'elder' })).toBe(true);
	});

	it('is false for anything else', () => {
		expect(isElder({ dragon_type: 'Mountain' })).toBe(false);
		expect(isElder({})).toBe(false);
		expect(isElder({ dragon_type: 1 })).toBe(false);
	});
});

describe('markerStyle', () => {
	it('gives every known kind an icon and says whose it is', () => {
		expect(markerStyle(marker('kill')).icon).toBe('swords');
		expect(markerStyle(marker('death')).icon).toBe('skull');
		expect(markerStyle(marker('kill')).ours).toBe(true);
		expect(markerStyle(marker('death')).ours).toBe(false);
	});

	it('makes every kind but a death ours, with an icon of its own', () => {
		const kinds = Object.keys(MARKER_STYLE);
		for (const kind of kinds) {
			expect(markerStyle(marker(kind)).ours).toBe(kind !== 'death');
		}
		// The recorder's twelve kinds each have an icon of their own. The two the
		// web app adds share one with `assist` and `baron`, which `ReviewIcon`
		// already maps, so they are left out of the count and asserted below.
		const recorderKinds = kinds.filter((k) => k !== 'takedown' && k !== 'epic');
		expect(recorderKinds).toHaveLength(12);
		expect(new Set(recorderKinds.map((k) => MARKER_STYLE[k]?.icon)).size).toBe(12);
		expect(MARKER_STYLE.takedown?.icon).toBe(MARKER_STYLE.assist?.icon);
		expect(MARKER_STYLE.epic?.icon).toBe(MARKER_STYLE.baron?.icon);
	});

	it('still draws a marker it has never heard of', () => {
		// A marker that vanished would be worse than a muted dot.
		const style = markerStyle(marker('from_the_future'));
		expect(style.icon).toBe('circle-dot');
		expect(style.label).toBe('from_the_future');
		expect(style.ours).toBeNull();
	});

	it('has a style for takedown and epic', () => {
		expect(markerStyle(marker('takedown'))).toEqual({
			icon: 'handshake',
			label: 'Takedown',
			ours: true
		});
		expect(markerStyle(marker('epic'))).toEqual({
			icon: 'crown',
			label: 'Epic monster',
			ours: true
		});
	});

	it("lets the marker's own ours win over the kind's, leaving icon and label", () => {
		const plain = markerStyle(marker('dragon'));
		expect(markerStyle({ ...marker('dragon'), ours: false })).toEqual({ ...plain, ours: false });
		expect(markerStyle({ ...marker('death'), ours: true }).ours).toBe(true);
		expect(markerStyle({ ...marker('kill'), ours: 'unknown' }).ours).toBe('unknown');
	});

	it('stays null for a kind it does not know, whatever the marker says', () => {
		for (const ours of [true, false, 'unknown'] as const) {
			expect(markerStyle({ ...marker('from_the_future'), ours }).ours).toBeNull();
		}
	});

	it('never changes the table', () => {
		const before = structuredClone(MARKER_STYLE);
		markerStyle({ ...marker('dragon'), ours: false });
		markerStyle({ ...marker('death'), ours: true });
		markerStyle({ ...marker('baron'), ours: 'unknown' });
		expect(MARKER_STYLE).toEqual(before);
	});
});

describe('markerTint', () => {
	const kill = markerStyle(marker('kill'));
	const death = markerStyle(marker('death'));
	const unknown = markerStyle(marker('from_the_future'));

	it('tints ours blue and a death red whichever side we played', () => {
		for (const side of ['blue', 'red'] as const) {
			expect(markerTint(kill, side), side).toBe('team-blue');
			expect(markerTint(death, side), side).toBe('team-red');
		}
	});

	it('is text-2 for a known kind when the side is unknown', () => {
		expect(markerTint(kill, null)).toBe('text-2');
		expect(markerTint(death, null)).toBe('text-2');
	});

	it('is muted for a kind it does not know, whatever the side', () => {
		for (const side of ['blue', 'red', null] as const) {
			expect(markerTint(unknown, side)).toBe('muted');
		}
	});

	it('tints takedown and epic on each side', () => {
		for (const kind of ['takedown', 'epic']) {
			const style = markerStyle(marker(kind));
			expect(markerTint(style, 'blue'), kind).toBe('team-blue');
			expect(markerTint(style, 'red'), kind).toBe('team-blue');
			expect(markerTint(style, null), kind).toBe('text-2');
		}
	});

	it("follows the marker's own ours on each side", () => {
		const cases = [
			[true, 'team-blue'],
			[false, 'team-red'],
			['unknown', 'text-2']
		] as const;
		for (const [ours, tint] of cases) {
			const style = markerStyle({ ...marker('dragon'), ours });
			expect(markerTint(style, 'blue'), `${ours}`).toBe(tint);
			expect(markerTint(style, 'red'), `${ours}`).toBe(tint);
			expect(markerTint(style, null), `${ours}`).toBe('text-2');
		}
	});

	it('stays text-2 for an unknown marker even when takenBy is set', () => {
		for (const side of ['blue', 'red', null] as const) {
			for (const takenBy of ['blue', 'red'] as const) {
				const style = markerStyle({ ...marker('dragon'), ours: 'unknown', takenBy });
				expect(markerTint(style, side), `${String(side)}/${takenBy}`).toBe('text-2');
			}
		}
	});
});

describe('markerRowTint', () => {
	const sides = ['blue', 'red', null] as const;

	it('colours unknown-owner markers by takenBy, including when viewer side is null', () => {
		for (const side of sides) {
			expect(
				markerRowTint({ ...marker('dragon'), ours: 'unknown', takenBy: 'blue' }, side),
				String(side)
			).toBe('team-blue');
			expect(
				markerRowTint({ ...marker('dragon'), ours: 'unknown', takenBy: 'red' }, side),
				String(side)
			).toBe('team-red');
		}
	});

	it('stays text-2 for an unknown-owner marker without a valid takenBy', () => {
		for (const side of sides) {
			expect(markerRowTint({ ...marker('dragon'), ours: 'unknown' }, side), String(side)).toBe(
				'text-2'
			);
			expect(
				markerRowTint(
					{ ...marker('dragon'), ours: 'unknown', takenBy: 'purple' as unknown as 'blue' },
					side
				),
				String(side)
			).toBe('text-2');
		}
	});

	it('matches markerTint when ours is true, false or omitted even if takenBy is set', () => {
		for (const side of sides) {
			for (const ours of [true, false, undefined] as const) {
				for (const takenBy of ['blue', 'red', undefined] as const) {
					const m: TimelineMarker = {
						...marker('dragon'),
						...(ours === undefined ? {} : { ours }),
						...(takenBy === undefined ? {} : { takenBy })
					};
					expect(
						markerRowTint(m, side),
						`${String(side)}/${String(ours)}/${String(takenBy)}`
					).toBe(markerTint(markerStyle(m), side));
				}
			}
			const deathWithTakenBy: TimelineMarker = { ...marker('death'), takenBy: 'blue' };
			expect(markerRowTint(deathWithTakenBy, side)).toBe(
				markerTint(markerStyle(deathWithTakenBy), side)
			);
		}
	});

	it('stays muted for an unrecognised kind even with ours unknown and takenBy set', () => {
		for (const side of sides) {
			expect(
				markerRowTint(
					{ ...marker('from_the_future'), ours: 'unknown', takenBy: 'blue' },
					side
				),
				String(side)
			).toBe('muted');
		}
	});
});

describe('splitByFootage', () => {
	type Row = TimelineMarker & { id: number };
	const at = (videoTimeS: number, id = videoTimeS): Row => ({ id, kind: 'kill', videoTimeS });

	it('keeps markers the file reaches', () => {
		const { inside, beyond } = splitByFootage([at(10), at(60)], 120);
		expect(inside.map((m) => m.videoTimeS)).toEqual([10, 60]);
		expect(beyond).toEqual([]);
	});

	it('separates the ones past the end rather than dropping them', () => {
		// They are real events, and for a recording that was never finalised they
		// are the only record that they happened.
		const { inside, beyond } = splitByFootage([at(10), at(200)], 120);
		expect(inside.map((m) => m.videoTimeS)).toEqual([10]);
		expect(beyond.map((m) => m.videoTimeS)).toEqual([200]);
	});

	it('keeps a marker exactly at the end', () => {
		// The last frame is in the file. Only past it is not.
		expect(splitByFootage([at(120)], 120).inside).toHaveLength(1);
	});

	it('draws everything while the duration is still unknown', () => {
		// Before `loadedmetadata` lands the duration is 0, and treating that as
		// "no footage" would empty the whole timeline for a frame.
		for (const unknown of [0, Number.NaN, Number.POSITIVE_INFINITY, -1]) {
			const { inside, beyond } = splitByFootage([at(10), at(200)], unknown);
			expect(inside, String(unknown)).toHaveLength(2);
			expect(beyond, String(unknown)).toHaveLength(0);
		}
	});

	it('holds the order it was given, in both halves', () => {
		const { inside, beyond } = splitByFootage([at(5), at(300), at(9), at(400)], 60);
		expect(inside.map((m) => m.videoTimeS)).toEqual([5, 9]);
		expect(beyond.map((m) => m.videoTimeS)).toEqual([300, 400]);
	});

	it("copies rather than aliasing, so a caller cannot sort the store's array", () => {
		const markers = [at(10)];
		const { inside } = splitByFootage(markers, 120);
		expect(inside).not.toBe(markers);
	});

	it('says nothing is beyond an empty list', () => {
		expect(splitByFootage([], 120)).toEqual({ inside: [], beyond: [] });
	});

	it("returns the caller's own objects, with their own fields", () => {
		const markers = [at(10, 1), at(200, 2)];
		const { inside, beyond } = splitByFootage(markers, 120);
		expect(inside[0]).toBe(markers[0]);
		expect(beyond[0]).toBe(markers[1]);
		expect(inside.map((m) => m.id)).toEqual([1]);
		expect(beyond.map((m) => m.id)).toEqual([2]);
		// The unknown-duration branch keeps them too.
		expect(splitByFootage(markers, 0).inside[1]).toBe(markers[1]);
	});
});

describe('isShown', () => {
	it("hides the announcer's kinds, which repeat a kill the review already shows", () => {
		expect(isShown(marker('multikill'))).toBe(false);
		expect(isShown(marker('first_blood'))).toBe(false);
		expect(isShown(marker('ace'))).toBe(false);
		expect([...HIDDEN_KINDS].sort()).toEqual(['ace', 'first_blood', 'multikill']);
	});

	it('shows everything else, including a kind it has never heard of', () => {
		for (const kind of [
			'kill',
			'death',
			'assist',
			'dragon',
			'turret',
			'takedown',
			'epic',
			'supermassive_objective'
		]) {
			expect(isShown(marker(kind))).toBe(true);
		}
	});
});

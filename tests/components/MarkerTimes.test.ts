import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import MarkerTimes from '../../src/lib/components/MarkerTimes.svelte';

describe('MarkerTimes', () => {
	it('always shows the position in the recording', () => {
		const { body } = render(MarkerTimes, { props: { marker: { kind: 'kill', videoTimeS: 90 } } });
		expect(body).toContain('1:30');
		expect(body).toContain('Position in the recording');
		expect(body).not.toContain('Game clock');
	});

	it('shows the game clock only when the app supplies one', () => {
		const { body } = render(MarkerTimes, {
			props: { marker: { kind: 'kill', videoTimeS: 90, gameTimeS: 1470 } }
		});
		expect(body).toContain('marker-game-time');
		expect(body).toContain('24:30');
		expect(body).toContain('1:30');
	});

	it('ignores a game clock that is not a finite number', () => {
		const { body } = render(MarkerTimes, {
			props: { marker: { kind: 'kill', videoTimeS: 90, gameTimeS: Number.NaN } }
		});
		expect(body).not.toContain('marker-game-time');
	});

	it('shows ranges on both clocks for a grouped row', () => {
		const row = [
			{ kind: 'voidgrubs', videoTimeS: 505, gameTimeS: 480 },
			{ kind: 'voidgrubs', videoTimeS: 514, gameTimeS: 489 },
			{ kind: 'voidgrubs', videoTimeS: 523, gameTimeS: 498 }
		];
		const { body } = render(MarkerTimes, { props: { marker: row[0]!, row } });
		expect(body).toContain('marker-game-time');
		expect(body).toContain('8:00–8:18');
		expect(body).toContain('8:25–8:43');
	});

	it('draws the game clock range over only the events that have one', () => {
		const row = [
			{ kind: 'voidgrubs', videoTimeS: 505, gameTimeS: 480 },
			{ kind: 'voidgrubs', videoTimeS: 514 },
			{ kind: 'voidgrubs', videoTimeS: 523, gameTimeS: Number.NaN }
		];
		const { body } = render(MarkerTimes, { props: { marker: row[0]!, row } });
		expect(body).toContain('marker-game-time');
		expect(body).toContain('>8:00<');
		expect(body).toContain('>8:25–8:43<');
	});
});

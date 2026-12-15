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
});

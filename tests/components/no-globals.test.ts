import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import MarkerTimes from '../../src/lib/components/MarkerTimes.svelte';
import ReviewIcon from '../../src/lib/components/ReviewIcon.svelte';
import Select from '../../src/lib/components/Select.svelte';
import Timeline from '../../src/lib/components/Timeline.svelte';
import { viewingWindow } from '../../src/lib/timeline/window.js';

const TRAPPED = ['window', 'document', 'ResizeObserver'] as const;

/**
 * Runs `fn` with each browser global defined as a getter that throws, so a
 * component that reads one while rendering fails, and so does a `typeof window`
 * guard (`typeof` on a property reads it). Each descriptor is put back after,
 * or the property deleted if there was none. `navigator` is left alone: Node
 * defines it.
 */
function withTrappedGlobals(fn: () => void) {
	const saved = TRAPPED.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
	try {
		for (const name of TRAPPED) {
			Object.defineProperty(globalThis, name, {
				get() {
					throw new Error(`touched ${name}`);
				},
				configurable: true
			});
		}
		fn();
	} finally {
		for (const [name, descriptor] of saved) {
			if (descriptor) Object.defineProperty(globalThis, name, descriptor);
			else delete (globalThis as Record<string, unknown>)[name];
		}
	}
}

const base = {
	markers: [
		{ kind: 'kill', videoTimeS: 10 },
		{ kind: 'dragon', videoTimeS: 12 },
		{ kind: 'death', videoTimeS: 300 }
	],
	samples: [
		{ videoTimeS: 0, gold: -100, kills: 0, cs: 0 },
		{ videoTimeS: 600, gold: 200, kills: 2, cs: 4 }
	],
	side: 'blue' as const,
	metric: 'gold' as const,
	window: viewingWindow(0, 600, 600),
	currentTimeS: 120
};

describe('rendering on the server', () => {
	it('can see the trap', () => {
		withTrappedGlobals(() => {
			expect(() => typeof (globalThis as Record<string, unknown>).window).toThrow('touched window');
		});
		expect(Object.getOwnPropertyDescriptor(globalThis, 'window')?.get).toBeUndefined();
	});

	it('touches no browser global in any component', () => {
		const children = createRawSnippet(() => ({ render: () => '<option>One</option>' }));
		const layer = createRawSnippet<[{ fraction: (t: number) => number }]>((arg) => ({
			render: () => `<i>${arg().fraction(60)}</i>`
		}));
		const noop = () => {};
		// `render` is lazy: nothing runs until `body` is read, so each is read
		// here, inside the trap.
		withTrappedGlobals(() => {
			const bodies = [
				render(Timeline, {
					props: {
						...base,
						onmetric: noop,
						onseek: noop,
						onscrub: noop,
						onscrubstart: noop,
						layer
					}
				}).body,
				render(Timeline, {
					props: {
						...base,
						own: [
							{ videoTimeS: 0, gold: 500, cs: 0, level: 1 },
							{ videoTimeS: 600, gold: 9000, cs: 90, level: 12 }
						],
						metric: 'my-gold' as const,
						metricHref: (m: string) => `?metric=${m}`,
						onseek: noop
					}
				}).body,
				render(Timeline, { props: base }).body,
				render(Timeline, { props: { ...base, side: null } }).body,
				render(MarkerTimes, { props: { marker: { kind: 'kill', videoTimeS: 5, gameTimeS: 9 } } })
					.body,
				render(MarkerTimes, {
					props: { marker: { kind: 'kill', videoTimeS: 5, gameTimeS: 9 }, oneClock: true }
				}).body,
				render(MarkerTimes, {
					props: {
						marker: { kind: 'voidgrubs', videoTimeS: 5, gameTimeS: 9 },
						row: [
							{ kind: 'voidgrubs', videoTimeS: 5, gameTimeS: 9 },
							{ kind: 'voidgrubs', videoTimeS: 12, gameTimeS: 16 }
						]
					}
				}).body,
				render(ReviewIcon, { props: { name: 'skull' } }).body,
				render(Select, { props: { children } }).body
			];
			for (const body of bodies) expect(body).toContain('<');
		});
	});
});

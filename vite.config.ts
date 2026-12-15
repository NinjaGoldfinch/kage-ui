import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// Two kinds of test, kept apart because Svelte resolves differently in each:
// - `server`: pure modules, and components rendered with `svelte/server`'s `render`. Node's
//   own export conditions, so `svelte` is its server build: this is how a SvelteKit page
//   renders the component before any script runs.
// - `dom`: `*.dom.test.ts`, components mounted in jsdom with `mount`. The `browser` condition,
//   or `svelte` resolves to its server build and `mount` throws.
export default defineConfig({
	plugins: [svelte()],
	test: {
		// The seed has no tests; U-01 adds the first and removes this line.
		passWithNoTests: true,
		projects: [
			{
				extends: true,
				test: {
					name: 'server',
					environment: 'node',
					include: ['tests/**/*.test.ts'],
					exclude: ['tests/**/*.dom.test.ts']
				}
			},
			{
				extends: true,
				resolve: { conditions: ['browser'] },
				test: {
					name: 'dom',
					environment: 'jsdom',
					include: ['tests/**/*.dom.test.ts']
				}
			}
		]
	}
});

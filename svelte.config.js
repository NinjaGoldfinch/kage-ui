/** @type {import('@sveltejs/vite-plugin-svelte').SvelteConfig} */
export default {
	// No preprocess: Svelte 5 compiles a component's TypeScript itself, so `dist/` ships
	// components with their type annotations and consumers need Svelte 5 (the peer range).
	compilerOptions: { runes: true }
};

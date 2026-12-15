/**
 * Props a test can change after `mount`. Svelte tracks reads of a `$state`
 * proxy, so assigning to a field re-renders the component that was given it.
 */
export function reactive<T extends Record<string, unknown>>(initial: T): T {
	const props = $state(initial);
	return props;
}

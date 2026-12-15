/**
 * What jsdom does not implement but the timeline needs: `ResizeObserver`.
 *
 * Svelte uses one to back `bind:clientWidth`, which `Timeline.svelte` needs
 * because marker clusters are measured in pixels. Import this from a dom test
 * that needs it; jsdom has no `ResizeObserver` of its own.
 *
 * **It never fires on its own**, and it must not: an element's width in jsdom
 * is zero, so a stub that invented a callback would be inventing a layout, and
 * every test would then be asserting against a number nobody chose.
 *
 * `resizeTo` is the way in. A test that needs a laid-out width says so, in the
 * test, with the number visible beside the assertion that depends on it.
 */
interface Watcher {
	callback: ResizeObserverCallback;
	targets: Set<Element>;
}

const watchers = new Set<Watcher>();

if (typeof globalThis.ResizeObserver !== 'function') {
	globalThis.ResizeObserver = class {
		#watcher: Watcher;
		constructor(callback: ResizeObserverCallback) {
			this.#watcher = { callback, targets: new Set() };
			watchers.add(this.#watcher);
		}
		observe(target: Element) {
			this.#watcher.targets.add(target);
		}
		unobserve(target: Element) {
			this.#watcher.targets.delete(target);
		}
		disconnect() {
			watchers.delete(this.#watcher);
		}
	} as unknown as typeof ResizeObserver;
}

/**
 * Gives an element a width and tells whoever is observing it.
 *
 * Svelte's `bind:clientWidth` reads the property back when the observer fires,
 * so both halves are needed: the property is what the binding sees, and the
 * callback is what makes it look.
 */
export function resizeTo(target: Element, width: number, height = 100): void {
	Object.defineProperty(target, 'clientWidth', { value: width, configurable: true });
	Object.defineProperty(target, 'clientHeight', { value: height, configurable: true });
	const entry = { target, contentRect: { width, height } } as unknown as ResizeObserverEntry;
	for (const watcher of watchers) {
		if (watcher.targets.has(target)) watcher.callback([entry], null as never);
	}
}

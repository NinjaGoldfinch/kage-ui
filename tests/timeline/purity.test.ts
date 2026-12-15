import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '../../src/lib');

/** Every `.ts` file under `dir`, recursively. */
function tsFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return tsFiles(path);
		return path.endsWith('.ts') ? [path] : [];
	});
}

/**
 * The text with `//` line comments and block comments removed, so a comment
 * may talk about `document` while code may not use it. String literals are
 * not parsed: nothing in `src/lib` holds `//` or a block-comment opener inside
 * a string, and a miss there would only hide text, never invent a match.
 */
export function stripComments(text: string): string {
	return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

// `window` is also the name of a parameter holding a `ViewingWindow`, so it is
// refused only when followed by something that is not one of that type's fields,
// or by `js`, which is the module `./timeline/window.js`.
const REFUSED: [string, RegExp][] = [
	['svelte', /svelte/],
	['port/', /port\//],
	['$app', /\$app/],
	['$env', /\$env/],
	['@tauri-apps', /@tauri-apps/],
	['document', /\bdocument\b/],
	['Date', /\bDate\b/],
	['performance.', /\bperformance\./],
	['globalThis', /\bglobalThis\b/],
	['requestAnimationFrame', /requestAnimationFrame/],
	['window.', /\bwindow\.(?!start\b|end\b|span\b|js\b)/],
	['localStorage', /\blocalStorage\b/],
	['navigator', /\bnavigator\b/],
	['location.', /\blocation\./],
	['setTimeout', /\bsetTimeout\b/],
	['setInterval', /\bsetInterval\b/],
	['Math.random', /Math\.random/]
];

describe('stripComments', () => {
	it('removes a comment holding a refused word and keeps code holding it', () => {
		const text = [
			'// document is only talked about here',
			'/* and Date',
			'   here */',
			'const kept = document.title;'
		].join('\n');
		const stripped = stripComments(text);
		expect(stripped).not.toContain('Date');
		expect(stripped).not.toContain('talked about');
		expect(stripped).toContain('const kept = document.title;');
	});
});

/** The one place a `.svelte` file may be named from a `.ts` file: the entry's re-exports. */
const COMPONENT_SPECIFIER = /'\.\/components\/[A-Za-z]+\.svelte'/g;

/** A `.ts` file's code as the rules below read it. */
function codeOf(file: string): string {
	const text = readFileSync(file, 'utf8');
	const code = stripComments(text);
	return file === join(ROOT, 'index.ts') ? code.replace(COMPONENT_SPECIFIER, "''") : code;
}

/** Every `.svelte` file under `dir`, recursively. */
function svelteFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return svelteFiles(path);
		return path.endsWith('.svelte') ? [path] : [];
	});
}

/** The markup with `<!-- -->` comments, and the script's `//` and block comments, removed. */
export function stripSvelteComments(text: string): string {
	return stripComments(text.replace(/<!--[\s\S]*?-->/g, ''));
}

describe('src/lib', () => {
	const files = tsFiles(ROOT);

	it('has the timeline modules to scan', () => {
		expect(files.length).toBeGreaterThanOrEqual(9);
	});

	it('imports only relatively', () => {
		for (const file of files) {
			const code = codeOf(file);
			const specifiers = [...code.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!);
			for (const spec of specifiers) {
				expect(
					spec.startsWith('./') || spec.startsWith('../'),
					`${relative(ROOT, file)} imports ${spec}`
				).toBe(true);
			}
		}
	});

	it('names no app, framework, clock or browser global in code', () => {
		for (const file of files) {
			const code = codeOf(file);
			for (const [name, pattern] of REFUSED) {
				expect(pattern.test(code), `${relative(ROOT, file)} uses ${name}`).toBe(false);
			}
		}
	});
});

describe('stripSvelteComments', () => {
	it('removes markup, line and block comments but keeps code', () => {
		const text = ['<!-- fetch( in markup -->', '// setTimeout', '/* $app */', '<p>{localStorage}</p>'].join(
			'\n'
		);
		const stripped = stripSvelteComments(text);
		expect(stripped).not.toContain('fetch(');
		expect(stripped).not.toContain('setTimeout');
		expect(stripped).not.toContain('$app');
		expect(stripped).toContain('localStorage');
	});
});

// What no component may do. `window` and `document` are not here: the plan's rule for them is
// that they are only read in handlers and effects, which `no-globals.test.ts` checks by rendering.
const COMPONENT_REFUSED: [string, RegExp][] = [
	['$app', /\$app/],
	['$env', /\$env/],
	['@tauri-apps', /@tauri-apps/],
	['port/', /port\//],
	['{@html', /\{@html/],
	['<style', /<style/],
	['<svelte:head', /<svelte:head/],
	['fetch(', /\bfetch\(/],
	['localStorage', /\blocalStorage\b/],
	['setTimeout', /\bsetTimeout\b/],
	['setInterval', /\bsetInterval\b/]
];

describe('src/lib/components', () => {
	const COMPONENTS = join(ROOT, 'components');
	const files = svelteFiles(COMPONENTS);

	it('has the components to scan', () => {
		expect(files.length).toBeGreaterThanOrEqual(4);
	});

	it('names no app, head, inline style, raw html, network or timer', () => {
		for (const file of files) {
			const code = stripSvelteComments(readFileSync(file, 'utf8'));
			for (const [name, pattern] of COMPONENT_REFUSED) {
				expect(pattern.test(code), `${relative(ROOT, file)} uses ${name}`).toBe(false);
			}
		}
	});

	it('imports only relatively, from svelte, or one lucide icon at a time', () => {
		for (const file of files) {
			const code = stripSvelteComments(readFileSync(file, 'utf8'));
			const specifiers = [...code.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!);
			for (const spec of specifiers) {
				const allowed =
					spec.startsWith('./') ||
					spec.startsWith('../') ||
					spec === 'svelte' ||
					spec.startsWith('svelte/') ||
					/^@lucide\/svelte\/icons\/[a-z0-9-]+$/.test(spec);
				expect(allowed, `${relative(ROOT, file)} imports ${spec}`).toBe(true);
			}
		}
	});
});

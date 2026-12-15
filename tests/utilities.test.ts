import { compile } from '@tailwindcss/node';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
const UTILITIES = join(ROOT, 'src/lib/utilities.css');

const NAMES = [
	'card',
	'control',
	'raised-ring',
	'chip',
	'btn',
	'btn-primary',
	'btn-secondary',
	'btn-ghost',
	'btn-danger',
	'btn-armed',
	'segmented'
];

describe('utilities.css', () => {
	it('is emitted by Tailwind after the ninja-design theme, every utility of it', async () => {
		const compiler = await compile(
			`@import "tailwindcss"; @import "ninja-design/theme.css"; @import "${UTILITIES}";`,
			{ base: ROOT, onDependency: () => {} }
		);
		const css = compiler.build(NAMES);
		for (const name of NAMES) {
			expect(css, `.${name}`).toMatch(new RegExp(`\\.${name}\\s*\\{`));
		}
	});

	it('names only ninja-design colour tokens', () => {
		const tokensPath = createRequire(import.meta.url).resolve('ninja-design/tokens.json');
		const tokens = JSON.parse(readFileSync(tokensPath, 'utf8')) as {
			groups: { tokens: { name: string }[] }[];
		};
		const colours = new Set(
			tokens.groups.flatMap((g) => g.tokens.map((t) => t.name)).filter((n) => n.startsWith('--color-'))
		);
		// A moved or reshaped token file must not pass this by having nothing to check.
		expect(colours.size).toBeGreaterThan(0);

		const css = readFileSync(UTILITIES, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
		const used = [...css.matchAll(/var\((--color-[\w-]+)\)/g)].map((m) => m[1]!);
		expect(used.length).toBeGreaterThan(0);
		for (const name of used) expect(colours.has(name), name).toBe(true);
	});

	it('imports nothing and holds only the utilities listed', () => {
		const css = readFileSync(UTILITIES, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
		expect(css).not.toContain('@import');
		const declared = [...css.matchAll(/@utility\s+([\w-]+)/g)].map((m) => m[1]);
		expect(declared).toEqual(NAMES);
	});
});

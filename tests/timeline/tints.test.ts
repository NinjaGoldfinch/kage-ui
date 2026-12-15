import { describe, expect, it } from 'vitest';
import type { TintKey } from '../../src/lib/timeline/markers.js';
import { TINT } from '../../src/lib/timeline/tints.js';

describe('TINT', () => {
	it('maps each tint to the var() of the token it names', () => {
		const keys: TintKey[] = ['team-blue', 'team-red', 'text-2', 'muted'];
		expect(Object.keys(TINT).sort()).toEqual([...keys].sort());
		for (const key of keys) {
			expect(TINT[key]).toBe(`var(--color-${key})`);
		}
	});
});

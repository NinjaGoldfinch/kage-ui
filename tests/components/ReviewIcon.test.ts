import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import ReviewIcon from '../../src/lib/components/ReviewIcon.svelte';
import type { IconKey } from '../../src/lib/timeline/markers.js';

// A record, so adding an `IconKey` without listing it here is a type error.
const LISTED: Record<IconKey, true> = {
	swords: true,
	skull: true,
	handshake: true,
	flame: true,
	crown: true,
	eye: true,
	bug: true,
	castle: true,
	gem: true,
	star: true,
	zap: true,
	droplet: true,
	'circle-dot': true,
	pin: true,
	pencil: true,
	x: true,
	check: true,
	'circle-question-mark': true,
	lightbulb: true
};
const KEYS = Object.keys(LISTED) as IconKey[];

describe('ReviewIcon', () => {
	it.each(KEYS)('draws an svg for %s', (name) => {
		const { body } = render(ReviewIcon, { props: { name } });
		expect(body).toContain('<svg');
		expect(body).toContain('aria-hidden="true"');
	});

	it('takes a size and a class', () => {
		const { body } = render(ReviewIcon, { props: { name: 'skull', size: 12, class: 'extra' } });
		expect(body).toContain('width="12"');
		expect(body).toContain('extra');
	});
});

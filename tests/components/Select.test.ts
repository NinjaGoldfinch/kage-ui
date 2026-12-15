import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Select from '../../src/lib/components/Select.svelte';

const options = createRawSnippet(() => ({
	render: () => '<option value="a">Alpha</option>'
}));

describe('Select', () => {
	it('is a native select with the control class, its options and a chevron', () => {
		const { body } = render(Select, { props: { children: options, class: 'mine' } });
		expect(body).toContain('<select');
		expect(body).toMatch(/class="[^"]*\bcontrol\b[^"]*\bmine\b/);
		expect(body).toContain('<option value="a">Alpha</option>');
		expect(body).toContain('<svg');
	});

	it('passes other attributes to the select itself', () => {
		const { body } = render(Select, {
			props: { children: options, disabled: true, 'aria-label': 'Device' }
		});
		expect(body).toMatch(/<select[^>]*aria-label="Device"/);
		expect(body).toMatch(/<select[^>]*disabled/);
	});
});

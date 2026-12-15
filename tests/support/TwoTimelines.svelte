<!--
  Two Timelines in one component, so one `render` call numbers both. `$props.id()`
  counts per render, so two separate renders would hand out the same ids.
-->

<script lang="ts">
	import Timeline from '../../src/lib/components/Timeline.svelte';
	import type { AdvantageSample, OwnSample, ViewingWindow } from '../../src/lib/timeline/types.js';

	const {
		window,
		samples,
		own
	}: { window: ViewingWindow; samples: AdvantageSample[]; own: OwnSample[] } = $props();
	const noop = () => {};
</script>

<Timeline
	markers={[]}
	{samples}
	{own}
	side="blue"
	metric="gold"
	{window}
	currentTimeS={0}
	onseek={noop}
/>
<Timeline
	markers={[]}
	{samples}
	{own}
	side="blue"
	metric="my-gold"
	{window}
	currentTimeS={0}
	onseek={noop}
/>

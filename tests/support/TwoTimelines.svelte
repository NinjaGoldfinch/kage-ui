<!--
  Two Timelines in one component, so one `render` call numbers both. `$props.id()`
  counts per render, so two separate renders would hand out the same ids.
-->

<script lang="ts">
	import Timeline from '../../src/lib/components/Timeline.svelte';
	import type { MetricKey } from '../../src/lib/timeline/graph.js';
	import type { AdvantageSample, OwnSample, ViewingWindow } from '../../src/lib/timeline/types.js';

	const {
		window,
		samples,
		own,
		metrics = ['gold', 'my-gold']
	}: {
		window: ViewingWindow;
		samples: AdvantageSample[];
		own: OwnSample[];
		metrics?: [MetricKey, MetricKey];
	} = $props();
	const noop = () => {};
</script>

<Timeline
	markers={[]}
	{samples}
	{own}
	side="blue"
	metric={metrics[0]}
	{window}
	currentTimeS={0}
	onseek={noop}
/>
<Timeline
	markers={[]}
	{samples}
	{own}
	side="blue"
	metric={metrics[1]}
	{window}
	currentTimeS={0}
	onseek={noop}
/>

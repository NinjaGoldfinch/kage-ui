<!-- A Timeline whose layer opens the shared tooltip, as the recorder's notes do. -->

<script lang="ts">
	import Timeline from '../../src/lib/components/Timeline.svelte';
	import type { AdvantageSample, TimelineMarker } from '../../src/lib/timeline/types.js';
	import { viewingWindow } from '../../src/lib/timeline/window.js';

	const {
		says = 'A <b>note</b>',
		markers = [],
		samples = [],
		onseek
	}: {
		says?: string;
		markers?: readonly TimelineMarker[];
		samples?: readonly AdvantageSample[];
		onseek?: ((videoTimeS: number) => void) | undefined;
	} = $props();
</script>

<Timeline
	{markers}
	{samples}
	side="blue"
	metric="gold"
	window={viewingWindow(0, 600, 600)}
	currentTimeS={0}
	{onseek}
>
	{#snippet layer({ showTip, hideTip })}
		<button
			class="pin"
			aria-label="pin"
			onmouseenter={() => showTip('n1', 150)}
			onmouseleave={hideTip}
		></button>
	{/snippet}
	{#snippet layerTip(key)}
		<span class="tip-text">{key}: {says}</span>
	{/snippet}
</Timeline>

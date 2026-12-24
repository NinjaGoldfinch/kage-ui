<!-- A Timeline whose layer opens the shared tooltip, as the recorder's notes do. -->

<script lang="ts">
	import Timeline from '../../src/lib/components/Timeline.svelte';
	import { viewingWindow } from '../../src/lib/timeline/window.js';

	const { says = 'A <b>note</b>' }: { says?: string } = $props();
</script>

<Timeline
	markers={[]}
	samples={[]}
	side="blue"
	metric="gold"
	window={viewingWindow(0, 600, 600)}
	currentTimeS={0}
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

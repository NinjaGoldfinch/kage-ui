<!--
  A Timeline with a layer written as a real snippet. A raw snippet renders once
  and is only updated by its own `setup`, so it cannot show the layer following
  a prop; a template snippet can.
-->

<script lang="ts">
	import Timeline from '../../src/lib/components/Timeline.svelte';
	import type { ViewingWindow } from '../../src/lib/timeline/types.js';

	const { window }: { window: ViewingWindow } = $props();
</script>

<Timeline markers={[]} samples={[]} side="blue" metric="gold" {window} currentTimeS={0}>
	{#snippet layer({ fraction })}
		<i class="layered" data-a={fraction(150)}></i>
	{/snippet}
</Timeline>

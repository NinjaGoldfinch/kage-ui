<!--
  The clocks an event (or a grouped row of repeated events) has, in the order
  they are wanted.

  The game clock is the one people say out loud, "Baron at 24:30". The video
  time is where this file happens to keep the event, and it is the one that can
  be wrong when the alignment was never proven. **Both are shown when the app
  has both**, because the pair is the only place a bad alignment is visible: a
  kill the list calls 24:30 that seeks to black is a story the two numbers tell
  together and neither tells alone.

  A marker carries its video time. The game clock is the app's own number, so
  it is an optional `gameTimeS`, and the game clock is drawn only when it is a
  finite number. When `row` is given, each clock shows the range from its
  smallest to largest finite value (or one time when both match).

  Both clocks are shown by default. With `oneClock`, only one clock is drawn:
  the game clock when any event has a finite `gameTimeS`, or the video time
  when none does.
-->

<script lang="ts">
	import { formatTimeRange } from '../timeline/format.js';
	import type { TimelineMarker } from '../timeline/types.js';

	type TimedMarker = TimelineMarker & { gameTimeS?: number };

	const {
		marker,
		row,
		oneClock = false
	}: {
		marker: TimedMarker;
		row?: readonly TimedMarker[] | undefined;
		oneClock?: boolean | undefined;
	} = $props();

	const markers = $derived(row && row.length > 0 ? row : [marker]);
	const gameText = $derived(
		formatTimeRange(
			markers
				.map((m) => m.gameTimeS)
				.filter((t): t is number => typeof t === 'number' && Number.isFinite(t))
		)
	);
	const videoText = $derived(formatTimeRange(markers.map((m) => m.videoTimeS)));
</script>

<span class="marker-times ml-auto flex shrink-0 gap-3 tabular-nums">
	{#if gameText !== ''}
		<span class="marker-game-time text-text-2" title="Game clock">{gameText}</span>
	{/if}
	{#if !oneClock || gameText === ''}
		<span class="text-muted" title="Position in the recording">{videoText}</span>
	{/if}
</span>

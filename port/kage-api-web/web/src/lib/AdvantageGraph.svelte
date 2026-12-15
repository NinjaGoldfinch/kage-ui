<script lang="ts">
	import { untrack } from 'svelte';
	import {
		HALF_HEIGHT,
		VIEW_HEIGHT,
		VIEW_WIDTH,
		clampTime,
		availableMetrics,
		graphView,
		isTeamMetric,
		timeAtX,
		valueText
	} from '#lib/graph.ts';
	import type { AdvantagePoint, Choice, OwnPoint, Side } from '#lib/graph.ts';

	interface Props {
		points: AdvantagePoint[];
		own: OwnPoint[];
		side: Side | null;
		durationS: number;
		/** The choice the server read from `?metric=`, or the default. */
		initial: Choice;
		/** `?t=`, kept on the picker's links. */
		startS: number | null;
		currentTimeS: number;
		onseek: (timeS: number) => void;
	}

	let { points, own, side, durationS, initial, startS, currentTimeS, onseek }: Props = $props();
	// Unique per instance: clip ids are global to the document.
	const uid = $props.id();

	// Read once: the choice is the viewer's from then on, and the links only matter without script.
	let choice: Choice = $state(untrack(() => initial));
	const view = $derived(graphView(points, own, side, choice, durationS));
	const now = $derived(clampTime(currentTimeS, durationS));
	const nowX = $derived(durationS > 0 ? (now / durationS) * VIEW_WIDTH : 0);

	const LABELS: Record<Choice, string> = {
		gold: 'Gold',
		kills: 'Kills',
		cs: 'CS',
		'my-gold': 'Your gold',
		'my-cs': 'Your CS',
		'my-level': 'Your level',
		hide: 'Hide'
	};
	const TITLES: Record<Choice, string> = {
		gold: 'Gold difference over the recording',
		kills: 'Kill difference over the recording',
		cs: 'CS difference over the recording',
		'my-gold': 'Your gold over the recording',
		'my-cs': 'Your CS over the recording',
		'my-level': 'Your level over the recording',
		hide: 'Difference graph'
	};
	const choices = $derived<Choice[]>([...availableMetrics(points, own), 'hide']);

	const href = (value: Choice): string =>
		`?metric=${value}${startS === null ? '' : `&t=${startS}`}`;

	function pick(event: MouseEvent, value: Choice): void {
		// Keep the browser's own behaviour (a new tab or window) for anything but a plain click.
		if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		choice = value;
	}

	function seek(event: MouseEvent & { currentTarget: SVGSVGElement }): void {
		const rect = event.currentTarget.getBoundingClientRect();
		const t = timeAtX(event.clientX, rect.left, rect.width, durationS);
		if (t !== null) onseek(t);
	}
</script>

{#if view.state !== 'noSamples'}
	<div class="advantage">
		<nav aria-label="Graph">
			{#each choices as c (c)}
				{#if side === null && isTeamMetric(c)}
					<a aria-disabled="true">{LABELS[c]}</a>
				{:else}
					<a
						href={href(c)}
						aria-current={choice === c ? 'true' : undefined}
						onclick={(event) => pick(event, c)}>{LABELS[c]}</a
					>
				{/if}
			{/each}
		</nav>
		{#if view.state === 'noSide' || view.state === 'tooSparse'}
			<p class="message">{view.message}</p>
		{:else if view.state === 'curve'}
			<div class="plot">
				<!--
					No keydown handler: the document's hotkey listener acts on the arrows while this has
					focus, and a second one here would make one press step twice.
				-->
				<!-- svelte-ignore a11y_click_events_have_key_events (the arrows are handled by the document listener in hotkeys.ts) -->
				<svg
					viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
					preserveAspectRatio="none"
					role="slider"
					tabindex="0"
					aria-valuemin={0}
					aria-valuemax={durationS}
					aria-valuenow={Math.floor(now)}
					aria-valuetext={valueText(now, points, own, choice)}
					onclick={seek}
				>
					<title>{TITLES[choice]}</title>
					{#if view.mirrored}
						<defs>
							<clipPath id="{uid}-ahead"><rect x="0" y="0" width={VIEW_WIDTH} height={HALF_HEIGHT} /></clipPath>
							<clipPath id="{uid}-behind">
								<rect x="0" y={HALF_HEIGHT} width={VIEW_WIDTH} height={VIEW_HEIGHT - HALF_HEIGHT} />
							</clipPath>
						</defs>
						<path class="area ahead" d={view.area} clip-path="url(#{uid}-ahead)" />
						<path class="area behind" d={view.area} clip-path="url(#{uid}-behind)" />
						<line class="zero" x1="0" x2={VIEW_WIDTH} y1={HALF_HEIGHT} y2={HALF_HEIGHT} />
						<path class="line ahead" d={view.line} clip-path="url(#{uid}-ahead)" />
						<path class="line behind" d={view.line} clip-path="url(#{uid}-behind)" />
					{:else}
						<path class="area ahead" d={view.area} />
						<path class="line ahead" d={view.line} />
					{/if}
					<line class="now" x1={nowX} x2={nowX} y1="0" y2={VIEW_HEIGHT} />
				</svg>
				<p class="summary">{view.summary}</p>
			</div>
		{/if}
	</div>
{/if}

<style>
	.advantage {
		max-width: 64rem;
		margin-bottom: 1rem;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
		margin-bottom: 0.5rem;
	}
	nav a[aria-current='true'] {
		font-weight: bold;
		text-decoration: underline;
	}
	nav a[aria-disabled='true'] {
		color: #595959;
		text-decoration: none;
	}
	.message,
	.summary {
		margin: 0;
	}
	.plot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1rem;
	}
	svg {
		display: block;
		flex: 1 1 18rem;
		min-width: 0;
		max-width: 100%;
		height: 5rem;
		cursor: pointer;
		/* Neither colour carries the meaning alone: ahead is above the line, behind is below it. */
		border: 1px solid #c8c8c8;
	}
	svg:focus-visible {
		outline: 3px solid #1f6feb;
		outline-offset: 2px;
	}
	/* On white: #1f6feb is 4.63:1 and #b35900 is 4.83:1. */
	.ahead {
		--tone: #1f6feb;
	}
	.behind {
		--tone: #b35900;
	}
	.line {
		fill: none;
		stroke: var(--tone);
		stroke-width: 2;
		vector-effect: non-scaling-stroke;
	}
	.area {
		fill: var(--tone);
		fill-opacity: 0.25;
		stroke: none;
	}
	.zero {
		stroke: #595959;
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
	.now {
		stroke: #1a1a1a;
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
</style>

<!--
  The rich timeline: the marker glyphs, the advantage curve, the ruler and the
  playhead, in a card.

  The glyphs have a lane of their own along the top of the track, so they hide
  none of the curve. The lane is there whatever the data, so the height does not
  change with it. A cluster's count is beside its icon, and glyphs that would
  overlap become one (`timeline/lane.ts`). The playhead's time is in the ruler
  strip, clear of the lane.

  A cluster's glyph takes the colour and highest-priority icon of whichever side
  counted more events in it (or `text-2` with the overall lead icon when tied)
  via `clusterGlyph`. Repeated events in the cluster with the same label and
  owner collapse into one tooltip row via `groupMarkers`, with a muted `×N`
  count and one clock's first-to-last range (the game clock, or the video time
  when none has one).

  Under those rows, a "Gold swing" line shows `goldSwing` across the video
  times of every event in the cluster (so it covers everything between the
  readings either side, not only the events listed) and does not depend on the
  chosen `metric`. Its colour follows the ours/theirs rule (`team-blue` when
  positive, `team-red` when negative, `text-2` at zero) with the sign always
  printed. When `goldSwing` is `null`, no line is drawn (not a dash or `0`).
  Each marker's accessible name ends with the same words when known, and a
  pin's `layerTip` tooltip never has it.

  The graph is ours minus theirs, so the area above the baseline is our team's,
  always `team-blue` (`--tl-ours`), and the area below is the enemy's, always
  `team-red` (`--tl-theirs`), whichever side of the map we played, so it needs
  no legend. The two figures in the heading, the glyphs and rows with a known
  owner follow the same rule. That is not ninja-design's meaning of `team-blue`,
  the Blue side of the map, and is deliberate. The one exception is a tooltip
  row of unknown owner with `takenBy`, whose icon takes the map side's colour
  via `markerRowTint` while the glyph stays neutral. `side` still decides
  whether a difference is drawn.

  The player's own gold, CS and level (`own`) are drawn as one line on a
  0-to-max scale instead: they are not a difference, so they need no side.

  **The metric picker works without script** when `metricHref` is given: it is
  a row of links, and with `onmetric` as well a plain click is intercepted.

  **The picker keeps to one line.** When the card's head is too narrow for the
  offered metrics on one row, it is a `Select` instead. The width is measured,
  in the browser only: the server draws the row, and so it stays without
  script. What is measured is a copy of the items at the package's own item
  size, so an app that makes the items smaller with its own CSS gets the
  `Select` a little sooner than it needs. In either form the picker has the
  class `timeline-metric`, which is how apps find it.

  With `onseek`, the graph is a `role="slider"` with a value text, for screen
  readers. It has no key handler of its own: both apps bind the arrow keys on
  the document, and a second handler would step twice.

  SVG ids are built from `$props.id()`, so two timelines on a page share none.

  **Every control is optional, and one that would do nothing is not drawn.**
  Without `onmetric` there is no metric picker; without `onseek` the markers
  are plain marks, not buttons, and so have no hover tooltip either; without
  `onscrub` and `onscrubstart` the track takes no pointer input.

  **The server's markup is the first client render.** Markers are clustered in
  pixels and the track's width is only known once it is measured, so until it
  is they are laid out at `ASSUMED_TRACK_WIDTH_PX`, and the ruler's labels are
  spaced for that width too. Nothing here reads a
  browser global while rendering.

  Until the window has a length (`window.span` above 0), as while a recording is
  still being finished, nothing can be placed: the track is empty (no markers,
  curve or `layer`) and keeps its height.

  `layer` is drawn inside the track, after the markers, for anything the app
  wants to pin to the timeline (its own notes, say). It is given `fraction`, the
  position of a video time in the current window, and `showTip` and `hideTip`,
  which open and close the markers' own tooltip over a pin. The app draws what
  it says in `layerTip`, given the key it passed to `showTip`. The track clips
  what is drawn in it, so a layer cannot draw a tooltip of its own.

  The layer covers the whole track, whose top 24 px are the marker lane: a pin
  there would cover the markers and take their presses. Pin to the graph's top
  edge (`top-6`) or just above the ruler (`bottom-7`).
-->

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { formatTime, formatTimeRange } from '../timeline/format.js';
	import {
		ASSUMED_TRACK_WIDTH_PX,
		CLUSTER_PX,
		clusterCentre,
		clusterGlyph,
		clusterMarkers,
		groupMarkers
	} from '../timeline/clusters.js';
	import {
		availableMetrics,
		figureTint,
		goldSwing,
		GRAPH_HEIGHT,
		GRAPH_WIDTH,
		graphView,
		isOwnMetric,
		METRIC_META,
		type MetricKey,
		type RulerLabel,
		metricAt,
		ownAt,
		rulerLabels,
		rulerLabelStep,
		valueText
	} from '../timeline/graph.js';
	import { GLYPH_EDGE, glyphUnits, separateClusters } from '../timeline/lane.js';
	import { markerRowTint, markerStyle, type TintKey } from '../timeline/markers.js';
	import { TINT } from '../timeline/tints.js';
	import type {
		AdvantageSample,
		OwnSample,
		Side,
		TimelineMarker,
		ViewingWindow
	} from '../timeline/types.js';
	import { windowFraction } from '../timeline/window.js';
	import MarkerTimes from './MarkerTimes.svelte';
	import ReviewIcon from './ReviewIcon.svelte';
	import Select from './Select.svelte';

	interface Props {
		markers: readonly TimelineMarker[];
		samples: readonly AdvantageSample[];
		/** The player's own readings. Not a difference, so they need no side. */
		own?: readonly OwnSample[];
		/** The map side the viewer played, or null when it is not known. */
		side: Side | null;
		metric: MetricKey;
		window: ViewingWindow;
		/** The video's position. */
		currentTimeS: number;
		/** Without it, no metric picker. */
		onmetric?: ((metric: MetricKey) => void) | undefined;
		/**
		 * Makes the picker a row of links that works without script. With
		 * `onmetric` too, a plain click calls it instead of following the link.
		 */
		metricHref?: ((metric: MetricKey) => string) | undefined;
		/** Without it, markers are not buttons. */
		onseek?: ((videoTimeS: number) => void) | undefined;
		/** Click-to-seek and hold-to-scrub. Without both, the track takes no pointer input. */
		onscrub?: ((track: HTMLElement, clientX: number) => void) | undefined;
		onscrubstart?: ((track: HTMLElement, e: PointerEvent) => void) | undefined;
		/**
		 * Drawn inside the track after the markers, given the window's own fraction
		 * and the tooltip: `showTip` on `mouseenter`, `hideTip` on `mouseleave`. The
		 * track's top 24 px are the marker lane, so pin below it (`top-6`) or above
		 * the ruler (`bottom-7`).
		 */
		layer?:
			| Snippet<
					[
						{
							fraction: (videoTimeS: number) => number;
							showTip: (key: string | number, videoTimeS: number) => void;
							hideTip: (e: MouseEvent) => void;
						}
					]
			  >
			| undefined;
		/** What the tooltip says for a key the layer passed to `showTip`. */
		layerTip?: Snippet<[string | number]> | undefined;
	}

	const {
		markers,
		samples,
		own = [],
		side,
		metric,
		window,
		currentTimeS,
		onmetric,
		metricHref,
		onseek,
		onscrub,
		onscrubstart,
		layer,
		layerTip
	}: Props = $props();

	const uid = $props.id();

	// Written out in full so Tailwind finds each class.
	const ALIGN_CLASS = {
		start: 'translate-x-0 pl-2',
		centre: '-translate-x-1/2',
		end: '-translate-x-full pr-2'
	} as const;

	const PICKER_LABEL: Record<MetricKey, string> = {
		gold: 'Gold',
		kills: 'Kills',
		cs: 'CS',
		'my-gold': 'Your gold',
		'my-cs': 'Your CS',
		'my-level': 'Your level',
		none: 'Off'
	};

	const SLIDER_LABEL: Record<Exclude<MetricKey, 'none'>, string> = {
		gold: 'Gold difference over the recording',
		kills: 'Kill difference over the recording',
		cs: 'CS difference over the recording',
		'my-gold': 'Your gold over the recording',
		'my-cs': 'Your CS over the recording',
		'my-level': 'Your level over the recording'
	};

	const offered = $derived<MetricKey[]>([...availableMetrics(samples, own), 'none']);
	// `Off` goes with the rest when nothing else can be chosen: with no side and
	// no own data every item is unavailable.
	function isDisabled(m: MetricKey): boolean {
		if (view.disabled.includes(m)) return true;
		return m === 'none' && offered.every((o) => o === 'none' || view.disabled.includes(o));
	}

	// Both 0 until measured, and on the server always, so the row is drawn.
	let headWidth = $state(0);
	let rowWidth = $state(0);
	// `>=`, not `>`: `clientWidth` is rounded to a whole number. At a 360 px page
	// the head is 294 px while four metrics need 294.08 px, which rounds to 294
	// although the row wraps. Rounding keeps order, so a strictly smaller figure
	// always fits.
	const narrow = $derived(headWidth > 0 && rowWidth >= headWidth);
	let link = $state<HTMLAnchorElement>();

	// Raised for each choice, so that the `Select`'s binding reads `metric` again.
	let choices = $state(0);

	function choose(select: HTMLSelectElement) {
		const chosen = select.value as MetricKey;
		choices += 1;
		// The app last, so a callback that throws leaves nothing behind.
		if (onmetric) onmetric(chosen);
		else if (metricHref && link) {
			link.href = metricHref(chosen);
			link.click();
		}
	}

	/** What the `Select` shows: always the app's `metric`. */
	function shownMetric(): MetricKey {
		void choices;
		return metric;
	}

	/** A plain primary click is the app's; Ctrl, Meta, Shift, Alt and other buttons keep the browser's. */
	function plainClick(e: MouseEvent): boolean {
		return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
	}

	let body = $state<HTMLElement>();
	let tooltip = $state<HTMLElement>();
	let bodyWidth = $state(0);

	const view = $derived(graphView(samples, own, metric, side, window, windowFraction));
	const playheadPct = $derived(windowFraction(currentTimeS, window) * 100);
	// With no length, every position is 0, so nothing can be placed yet.
	const hasLength = $derived(window.span > 0);

	// Our team's colour and the enemy's, whichever side of the map we played.
	const ours = TINT['team-blue'];
	const theirs = TINT['team-red'];
	// The own curve's fill. **Not in DESIGN.md: the owner's choice.** Built as
	// `text-2` whatever the side; this is the one place to change it.
	const ownTint = TINT['text-2'];

	const slider = $derived(onseek !== undefined && view.kind === 'curve');
	// Clamped, as the playhead can sit in the lead-in or past the window's end.
	const valueMin = $derived(Math.floor(window.start));
	const valueMax = $derived(Math.floor(window.end));
	const valueNow = $derived(Math.min(valueMax, Math.max(valueMin, Math.floor(currentTimeS))));

	// The figure at the playhead and at the end, and the playhead's own time, all
	// measured from the window's start as the controls and the ruler are.
	const atPlayhead = $derived.by(() => {
		if (view.kind !== 'curve' || metric === 'none') return { value: null, text: '—' };
		const value = isOwnMetric(metric)
			? ownAt(own, metric, currentTimeS)
			: metricAt(samples, metric, side, currentTimeS);
		return { value, text: value === null ? '—' : METRIC_META[metric].format(value) };
	});
	// Only a difference has a sign to colour; the player's own figures stay `text`.
	function figureColour(value: number | null): string | undefined {
		return view.kind === 'curve' && view.mirrored ? TINT[figureTint(value)] : undefined;
	}
	const playheadTime = $derived(formatTime(Math.max(0, currentTimeS - window.start)));

	// Clusters are measured in pixels, so they have to be recomputed when the
	// element resizes. `bind:clientWidth` is the measurement with the observer
	// built in. It is 0 until measured, and on the server always, so the layout
	// falls back to an assumed width rather than to no markers at all.
	const trackWidth = $derived(bodyWidth || ASSUMED_TRACK_WIDTH_PX);
	const xOf = (videoTimeS: number) => windowFraction(videoTimeS, window) * trackWidth;
	const clusters = $derived(
		hasLength
			? separateClusters(
					clusterMarkers(markers, (m) => xOf(m.videoTimeS), CLUSTER_PX),
					xOf,
					trackWidth
				)
			: []
	);

	const ruler = $derived.by(() => {
		const span = window.span;
		if (span <= 0) return { step: 0, labels: [] as RulerLabel[] };
		return { step: rulerLabelStep(span, trackWidth), labels: rulerLabels(span, trackWidth) };
	});

	// The minor ticks: a repeating gradient whose period is a percentage, so they
	// rescale with the container without any JS.
	const minorGap = $derived(`${((ruler.step / 4 / (window.span || 1)) * 100).toFixed(4)}%`);

	/**
	 * Lets a marker go after a pointer press, so the next arrow key or Space does
	 * not match `:focus-visible` on it. Enter and Space raise a click whose
	 * `detail` is 0, and keep focus.
	 */
	function seekFrom(e: MouseEvent & { currentTarget: HTMLElement }, videoTimeS: number) {
		onseek?.(videoTimeS);
		if (e.detail > 0) e.currentTarget.blur();
	}

	/** What the tooltip is showing: a cluster, by index, or a pin in the app's layer, by its key. */
	let hovered = $state<{ cluster: number } | { key: string | number } | null>(null);
	const hoveredCluster = $derived(
		hovered && 'cluster' in hovered ? (clusters[hovered.cluster] ?? null) : null
	);
	const hoveredKey = $derived(hovered && 'key' in hovered ? hovered.key : null);
	let tooltipLeft = $state(0);
	let scrollable = $state(false);

	/** Shared `markerRowTint` across a grouped row's markers, or `text-2` when they disagree. */
	function rowTint(rowMarkers: readonly TimelineMarker[]): TintKey {
		const first = markerRowTint(rowMarkers[0]!, side);
		return rowMarkers.every((m) => markerRowTint(m, side) === first) ? first : 'text-2';
	}

	/** Gold swing across all events in `cluster`, independent of the chosen `metric`. */
	function swingOf(cluster: readonly TimelineMarker[]): number | null {
		return goldSwing(
			samples,
			side,
			cluster.map((m) => m.videoTimeS)
		);
	}

	// A glyph or pin removed with the length raises no `mouseleave`.
	$effect(() => {
		if (!hasLength) hovered = null;
	});

	/**
	 * Puts the tooltip over its glyph without letting it leave the timeline.
	 *
	 * `left` used to be the glyph's own percentage, which with
	 * `translateX(-50%)` put half the box outside the track for any glyph near
	 * either end, and the page grew sideways to contain it, which is what made
	 * the window scrollable. Clamping needs the rendered width, so it cannot be
	 * expressed in CSS.
	 *
	 * The CSS caps the box at the timeline's width, so a box as wide as the
	 * timeline lands flush at both ends, and `max` before `min` only settles
	 * rounding.
	 */
	function placeTooltip(percent: number) {
		const width = body?.clientWidth ?? 0;
		if (width === 0 || !tooltip) return;
		const half = tooltip.offsetWidth / 2;
		tooltipLeft = Math.max(half, Math.min((percent / 100) * width, width - half));
		// Only a tooltip that actually overflows takes the pointer. It reaches the
		// top of the track, so making it hoverable unconditionally would put a
		// dead strip over the edge of the glyphs underneath it.
		scrollable = tooltip.scrollHeight > tooltip.clientHeight;
		if (scrollable) tooltip.scrollTop = 0;
	}

	function showTooltip(target: { cluster: number } | { key: string | number }, percent: number) {
		hovered = target;
		// Measured after the DOM has the content.
		queueMicrotask(() => placeTooltip(percent));
	}

	function hideTooltip(e: MouseEvent) {
		// A scrollable tooltip has to survive the pointer moving into it, or its
		// scrollbar is unreachable: leaving the glyph is what normally dismisses
		// it, and the tooltip is not inside the glyph container.
		const into = e.relatedTarget;
		if (scrollable && into instanceof Node && tooltip?.contains(into)) return;
		hovered = null;
	}

	const fraction = (videoTimeS: number) => windowFraction(videoTimeS, window);
	const showTip = (key: string | number, videoTimeS: number) => {
		if (layerTip) showTooltip({ key }, fraction(videoTimeS) * 100);
	};

	const scrubs = $derived(onscrub !== undefined || onscrubstart !== undefined);
</script>

<div
	class="vod-timeline card relative mt-4 p-4"
	style="--tl-ours:{ours}; --tl-theirs:{theirs}; --tl-own:{ownTint}"
>
	<div
		class="timeline-head mb-3 flex flex-wrap items-start justify-between gap-4"
		bind:clientWidth={headWidth}
	>
		<div class="flex min-h-7 min-w-0 flex-1 basis-64 flex-col justify-center">
			{#if view.kind === 'curve'}
				<p class="timeline-figures m-0 flex flex-wrap items-baseline gap-x-3 text-sm tabular-nums">
					<span class="font-medium">{view.label}</span>
					<span class="timeline-figure-now" style:color={figureColour(atPlayhead.value)}
						>{atPlayhead.text}<span class="text-muted">{` at ${playheadTime}`}</span></span
					>
					<span class="timeline-figure-end" style:color={figureColour(view.last)}
						>{view.end}<span class="text-muted">{' at end'}</span></span
					>
				</p>
			{:else}
				<p class="timeline-summary m-0 min-h-5 text-sm text-muted">{view.summary}</p>
			{/if}
		</div>
		{#if onmetric || metricHref}
			{#if headWidth > 0}
				<!-- The items on one row, never seen, to measure what they need. It is
             drawn whichever picker is, so the measurement does not depend on the
             choice between them, and clipped so it cannot widen the page. -->
				<div class="invisible absolute size-0 overflow-hidden" aria-hidden="true">
					<div
						class="timeline-picker-copy segmented w-max flex-nowrap"
						bind:clientWidth={rowWidth}
					>
						{#each offered as m (m)}
							<span class="btn h-7 px-3 font-normal">{PICKER_LABEL[m]}</span>
						{/each}
					</div>
				</div>
			{/if}
			{#if narrow}
				<!-- `basis-full`: the `Select` and a one-row picker are both 32 px high,
             and each takes a line of its own at the threshold, so the swap cannot
             add or remove a scrollbar and then flicker back. -->
				<div
					class="timeline-metric flex max-w-full shrink-0 basis-full"
					hidden={view.picker === 'hidden'}
				>
					<!-- The setter does nothing, and must: in a browser Svelte's update can
               run between the binding's own `change` listener and `onchange`, so a
               setter that changed state could put the old value back before
               `choose` reads it. jsdom does not show this. -->
					<Select
						aria-label="Metric"
						bind:value={shownMetric, () => {}}
						onchange={(e) => choose(e.currentTarget)}
					>
						{#each offered as m (m)}
							<option value={m} disabled={isDisabled(m)}>{PICKER_LABEL[m]}</option>
						{/each}
					</Select>
				</div>
				{#if metricHref && !onmetric}
					<!-- What a choice clicks. It is in the page, not made on the fly, so
               the click bubbles to an app's router. -->
					<a bind:this={link} href={metricHref(metric)} hidden aria-hidden="true" tabindex="-1"></a>
				{/if}
			{:else if metricHref}
				<nav
					class="timeline-metric segmented max-w-full shrink-0 flex-wrap"
					aria-label="Metric"
					hidden={view.picker === 'hidden'}
				>
					{#each offered as m (m)}
						{#if isDisabled(m)}
							<a
								class="btn h-7 px-3 font-normal {metric === m
									? 'btn-secondary'
									: 'btn-ghost'} aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
								aria-disabled="true"
								aria-current={metric === m ? 'true' : undefined}>{PICKER_LABEL[m]}</a
							>
						{:else}
							<a
								class="btn h-7 px-3 font-normal {metric === m ? 'btn-secondary' : 'btn-ghost'}"
								href={metricHref(m)}
								aria-current={metric === m ? 'true' : undefined}
								onclick={onmetric
									? (e) => {
											if (!plainClick(e)) return;
											e.preventDefault();
											onmetric(m);
										}
									: undefined}>{PICKER_LABEL[m]}</a
							>
						{/if}
					{/each}
				</nav>
			{:else if onmetric}
				<div
					class="timeline-metric segmented max-w-full shrink-0 flex-wrap"
					role="radiogroup"
					aria-label="Metric"
					hidden={view.picker === 'hidden'}
				>
					{#each offered as m (m)}
						<button
							type="button"
							role="radio"
							class="btn h-7 px-3 font-normal {metric === m ? 'btn-secondary' : 'btn-ghost'}"
							aria-checked={metric === m}
							disabled={isDisabled(m)}
							onclick={() => onmetric(m)}>{PICKER_LABEL[m]}</button
						>
					{/each}
				</div>
			{/if}
		{/if}
	</div>

	<div class="relative">
		<!-- svelte-ignore a11y_no_static_element_interactions: the track is a pointer-only scrub surface; keyboard seeking is the app's own player controls -->
		<div
			class="timeline-body relative h-28 overflow-hidden rounded-md bg-bg {scrubs
				? 'cursor-pointer touch-none'
				: ''}"
			bind:this={body}
			bind:clientWidth={bodyWidth}
			onpointerdown={onscrubstart
				? (e) => {
						// A press on a glyph jumps precisely rather than seeking to the glyph's
						// pixel position.
						if ((e.target as HTMLElement).closest('[data-cluster]')) return;
						onscrubstart(e.currentTarget as HTMLElement, e);
					}
				: undefined}
			onpointermove={onscrub ? (e) => onscrub(e.currentTarget as HTMLElement, e.clientX) : undefined}
		>
			{#if hasLength && view.kind === 'curve'}
				<!-- `preserveAspectRatio: none` stretches the viewBox to whatever this
             ends up being, so no JS is involved in sizing it. -->
				<!-- The slider has no key handler of its own: both apps bind the arrow
             keys on the document, and a second handler would step twice. It is
             the svg and not the track, as a slider's children are presentational
             and the track holds the marker buttons. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex: the role is a slider while `onseek` is given, and the rule cannot see a conditional role -->
				<svg
					class="timeline-graph absolute inset-x-0 top-6 block h-[calc(100%-3.25rem)] w-full focus-visible:-outline-offset-2"
					viewBox="0 0 {GRAPH_WIDTH} {GRAPH_HEIGHT}"
					preserveAspectRatio="none"
					role={slider ? 'slider' : undefined}
					tabindex={slider ? 0 : undefined}
					aria-hidden={slider ? undefined : 'true'}
					aria-label={slider && metric !== 'none' ? SLIDER_LABEL[metric] : undefined}
					aria-valuemin={slider ? valueMin : undefined}
					aria-valuemax={slider ? valueMax : undefined}
					aria-valuenow={slider ? valueNow : undefined}
					aria-valuetext={slider
						? valueText(currentTimeS, samples, own, metric, side, window.start)
						: undefined}
				>
					<defs>
						{#if view.mirrored}
							<clipPath id="{uid}-clip-ahead"
								><rect x="0" y="0" width={GRAPH_WIDTH} height="50" /></clipPath
							>
							<clipPath id="{uid}-clip-behind"
								><rect x="0" y="50" width={GRAPH_WIDTH} height="50" /></clipPath
							>
							<!-- 50% of the colour at the far edge, 4% at the baseline. -->
							<linearGradient
								id="{uid}-fill-ahead"
								gradientUnits="userSpaceOnUse"
								x1="0"
								y1="0"
								x2="0"
								y2="50"
							>
								<stop offset="0" style="stop-color:var(--tl-ours);stop-opacity:0.5" />
								<stop offset="1" style="stop-color:var(--tl-ours);stop-opacity:0.04" />
							</linearGradient>
							<linearGradient
								id="{uid}-fill-behind"
								gradientUnits="userSpaceOnUse"
								x1="0"
								y1="100"
								x2="0"
								y2="50"
							>
								<stop offset="0" style="stop-color:var(--tl-theirs);stop-opacity:0.5" />
								<stop offset="1" style="stop-color:var(--tl-theirs);stop-opacity:0.04" />
							</linearGradient>
						{:else}
							<!-- The same fade, toward the bottom edge. -->
							<linearGradient
								id="{uid}-fill-own"
								gradientUnits="userSpaceOnUse"
								x1="0"
								y1="10"
								x2="0"
								y2="100"
							>
								<stop offset="0" style="stop-color:var(--tl-own);stop-opacity:0.5" />
								<stop offset="1" style="stop-color:var(--tl-own);stop-opacity:0.04" />
							</linearGradient>
						{/if}
					</defs>
					{#if view.mirrored}
						<path
							class="tl-area tl-area-ahead"
							d={view.area}
							clip-path="url(#{uid}-clip-ahead)"
							fill="url(#{uid}-fill-ahead)"
							stroke="none"
						/>
						<path
							class="tl-area tl-area-behind"
							d={view.area}
							clip-path="url(#{uid}-clip-behind)"
							fill="url(#{uid}-fill-behind)"
							stroke="none"
						/>
						<line
							class="tl-baseline stroke-muted/60 stroke-1"
							x1="0"
							y1="50"
							x2={GRAPH_WIDTH}
							y2="50"
							vector-effect="non-scaling-stroke"
						/>
					{:else}
						<path
							class="tl-area tl-area-own"
							d={view.area}
							fill="url(#{uid}-fill-own)"
							stroke="none"
						/>
					{/if}
					<path
						class="tl-line fill-none stroke-text-2 stroke-2 [stroke-linejoin:round]"
						d={view.line}
						vector-effect="non-scaling-stroke"
					/>
				</svg>
			{/if}

			<!-- The marker lane, drawn with or without markers. -->
			<div
				class="timeline-glyphs pointer-events-none absolute inset-x-0 top-0 h-6 border-b border-border/40"
			>
				{#each clusters as cluster, index (index)}
					{@const glyph = clusterGlyph(cluster, side)}
					{@const percent = windowFraction(clusterCentre(cluster), window) * 100}
					{@const width = glyphUnits(cluster.length)}
					{@const inset = `calc(var(--spacing) * ${width / 2 + GLYPH_EDGE})`}
					{@const tint = TINT[glyph.tint]}
					{@const swing = swingOf(cluster)}
					{@const label =
						groupMarkers(cluster)
							.map(
								(r) =>
									`${r.label}${r.markers.length > 1 ? ` ×${r.markers.length}` : ''} at ${formatTimeRange(r.markers.map((m) => m.videoTimeS))}`
							)
							.join('; ') + (swing !== null ? `; gold swing ${METRIC_META.gold.format(swing)}` : '')}
					{#if onseek}
						<button
							type="button"
							class="marker-glyph btn pointer-events-auto absolute top-0.5 h-5 -translate-x-1/2 gap-0.5 rounded p-0 hover:z-[3] focus-visible:-outline-offset-2"
							data-space-plays="true"
							data-cluster={index}
							style="left:clamp({inset}, {percent.toFixed(3)}%, calc(100% - {inset})); width:calc(var(--spacing) * {width}); --marker-tint:{tint}; color:var(--marker-tint); background-color:color-mix(in oklab, var(--marker-tint) 25%, var(--color-surface))"
							aria-label={label}
							onclick={(e) => seekFrom(e, cluster[0]!.videoTimeS)}
							onmouseenter={() => showTooltip({ cluster: index }, percent)}
							onmouseleave={hideTooltip}
						>
							<ReviewIcon name={glyph.icon} size={12} />
							{#if cluster.length > 1}
								<span class="glyph-badge font-mono text-xs leading-none font-medium text-text"
									>{cluster.length}</span
								>
							{/if}
						</button>
					{:else}
						<!-- No handlers, so no hover tooltip: the label is the accessible name. -->
						<span
							role="img"
							class="marker-glyph btn absolute top-0.5 h-5 -translate-x-1/2 gap-0.5 rounded p-0"
							data-cluster={index}
							style="left:clamp({inset}, {percent.toFixed(3)}%, calc(100% - {inset})); width:calc(var(--spacing) * {width}); --marker-tint:{tint}; color:var(--marker-tint); background-color:color-mix(in oklab, var(--marker-tint) 25%, var(--color-surface))"
							aria-label={label}
						>
							<ReviewIcon name={glyph.icon} size={12} />
							{#if cluster.length > 1}
								<span class="glyph-badge font-mono text-xs leading-none font-medium text-text"
									>{cluster.length}</span
								>
							{/if}
						</span>
					{/if}
				{/each}
			</div>

			{#if hasLength}
				{@render layer?.({ fraction, showTip, hideTip: hideTooltip })}
			{/if}

			<div
				class="timeline-ruler absolute inset-x-0 bottom-0 h-7 border-t border-border/40 bg-top-left bg-no-repeat text-xs text-muted"
				style="background-image:repeating-linear-gradient(to right, color-mix(in oklab, var(--color-border) 70%, transparent) 0, color-mix(in oklab, var(--color-border) 70%, transparent) 1px, transparent 1px, transparent {minorGap}); background-size:100% 0.35rem"
			>
				{#each ruler.labels as label (label.t)}
					<!-- Spaced by the measured track width. The start label sits just inside
					the left end and only a label near the right end sits just inside the
					right one, so neither touches the edge or is cut off by `overflow:
					hidden`; every other label is centred on its tick. The strip leaves
					the same room below the figures as between them and its top line. -->
					<span
						class="ruler-label absolute top-1.5 whitespace-nowrap tabular-nums {ALIGN_CLASS[label.align]}"
						style="left:{((label.t / (window.span || 1)) * 100).toFixed(3)}%"
					>
						{formatTime(label.t)}
					</span>
				{/each}
			</div>

			<div
				class="timeline-playhead pointer-events-none absolute top-0 bottom-0 z-[4] -ml-px w-px bg-text"
				style="left:{playheadPct.toFixed(3)}%"
			>
				<!-- Shifted by its own share of its width, so it never leaves the
             track: flush left at the start, flush right at the end. -->
				<span
					class="timeline-playhead-time absolute bottom-1 left-0 rounded border border-border bg-bg/95 px-1 text-xs whitespace-nowrap tabular-nums"
					style="transform:translateX(-{playheadPct.toFixed(3)}%)">{playheadTime}</span
				>
			</div>
		</div>

		<!--
      Payload strings carry other players' names, which interpolation
      escapes. Capped at the smaller of 22rem and the timeline's width so it
      never sticks out of the card, and longer text wraps, mid-word if it must.
      Capped in height: a dense teamfight clusters into a list long
      enough to run off the top of the window, and past the cap it scrolls,
      since every marker in a cluster is one the user asked about by hovering
      it. Transparent to the pointer unless it overflows (`data-scrollable`),
      because it reaches the top of the track and would make the edge of the
      glyphs beneath it unhoverable. It comes down to the glyphs' top edge, so
      the pointer can pass into it without a gap.
    -->
		<!-- svelte-ignore a11y_no_static_element_interactions: the tooltip only keeps itself open while the pointer is over it, which is not an action -->
		<div
			class="timeline-tooltip absolute bottom-[calc(100%-0.125rem)] z-10 flex max-h-56 w-max max-w-[min(--spacing(88),100%)] -translate-x-1/2 flex-col gap-1 overflow-y-auto rounded border border-border bg-bg/95 px-2 py-1 text-xs whitespace-normal wrap-anywhere shadow-lg data-[scrollable=false]:pointer-events-none"
			bind:this={tooltip}
			hidden={hovered === null}
			data-scrollable={scrollable}
			style="left:{tooltipLeft}px"
			onmouseleave={hideTooltip}
		>
			{#if hoveredCluster}
				{#each groupMarkers(hoveredCluster) as row, i (i)}
					{@const first = row.markers[0]!}
					{@const style = markerStyle(first)}
					{@const n = row.markers.length}
					<span class="tooltip-row flex items-center gap-2">
						<span style="color:{TINT[rowTint(row.markers)]}"
							><ReviewIcon name={style.icon} size={12} /></span
						>{row.label}{#if n > 1}<span class="row-count shrink-0 text-muted tabular-nums"
								>×{n}</span
							>{/if}
						<MarkerTimes marker={first} row={row.markers} oneClock />
					</span>
				{/each}
				{@const swing = swingOf(hoveredCluster)}
				{#if swing !== null}
					<span class="tooltip-gold flex items-center justify-between gap-3 border-t border-border pt-1">
						<span class="text-muted">Gold swing</span>
						<span class="shrink-0 tabular-nums" style="color:{TINT[figureTint(swing)]}"
							>{METRIC_META.gold.format(swing)}</span
						>
					</span>
				{/if}
			{:else if hoveredKey !== null}
				{@render layerTip?.(hoveredKey)}
			{/if}
		</div>
	</div>
</div>

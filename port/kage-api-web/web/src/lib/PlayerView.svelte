<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { Snippet } from 'svelte';
	import AdvantageGraph from '#lib/AdvantageGraph.svelte';
	import MatchStats from '#lib/MatchStats.svelte';
	import { CUSTOM_NO_STATS, PLAYBACK_LOST } from '#lib/messages.ts';
	import { listenForHotkeys, keepKeysReachable, youMarkers } from '#lib/hotkeys.ts';
	import { postPlayback, startRefresher } from '#lib/player.ts';
	import type { Player } from '#lib/server/player.ts';
	import {
		formatDate,
		formatKda,
		formatLength,
		isoDate,
		resultLabel,
		statusLine
	} from '#lib/vod-format.ts';

	// The player both pages show: the owner's /vod/[id] and a share link's /v/[token]. The page
	// gives the path its refresher posts to, and what it shows besides the player.
	let {
		player,
		playbackPath,
		factsExtra,
		afterFacts,
		afterPlayback
	}: {
		player: Player;
		playbackPath: string;
		/** Inside the facts line, after the patch. */
		factsExtra?: Snippet;
		/** Straight after the facts line. */
		afterFacts?: Snippet;
		/** After the video, markers and status, before the review note. */
		afterPlayback?: Snippet;
	} = $props();

	const kda = $derived(formatKda(player.kills, player.deaths, player.assists));
	const result = $derived(resultLabel(player.result));
	const date = $derived(formatDate(player.recordedAt));
	const iso = $derived(isoDate(player.recordedAt));

	let video: HTMLVideoElement | undefined = $state();
	let lost = $state(false);
	// Read once: src is not reactive after the first render, or Svelte would set it again
	// on its own schedule and lose the seek made by the refresher.
	const initialSrc = untrack(() => player.video?.src);

	// The video's position, for the graph's slider and its current-time line.
	let now = $state(untrack(() => player.startS ?? 0));

	function seekGraph(timeS: number): void {
		if (video === undefined) return;
		video.currentTime = timeS;
		now = timeS;
	}

	function seek(event: MouseEvent, videoTimeS: number): void {
		if (video === undefined) return;
		// Keep the browser's own behaviour (a new tab or window) for anything but a plain click.
		if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		video.currentTime = videoTimeS;
	}

	onMount(() => {
		// Captured now, as the refresher does: the binding is cleared when the page goes.
		const el = video ?? null;
		const stopKeys = listenForHotkeys(document, () => el, () => youMarkers(player.timeline));
		if (el === null) return stopKeys;
		const stopRefocus = keepKeysReachable(document, el);
		const first = untrack(() => player);
		if (first.startS !== null) el.currentTime = first.startS;
		const onTime = (): void => {
			now = el.currentTime;
		};
		el.addEventListener('timeupdate', onTime);
		el.addEventListener('seeked', onTime);
		const stopRefresher = startRefresher({
			video: el,
			firstRefreshInMs: first.video?.refreshInMs ?? 0,
			fetchPlayback: () => postPlayback(playbackPath),
			onLost: () => {
				lost = true;
			},
			clock: {
				now: () => Date.now(),
				setTimeout: (fn, ms) => window.setTimeout(fn, ms),
				clearTimeout: (h) => window.clearTimeout(h as number)
			},
			doc: {
				visible: () => document.visibilityState === 'visible',
				onVisibility: (fn) => {
					document.addEventListener('visibilitychange', fn);
					return () => document.removeEventListener('visibilitychange', fn);
				}
			}
		});
		return () => {
			el.removeEventListener('timeupdate', onTime);
			el.removeEventListener('seeked', onTime);
			stopKeys();
			stopRefocus();
			stopRefresher();
		};
	});
</script>

<div class="player">
	<h1>{player.champion ?? 'Unknown champion'}</h1>
	<p class="facts">
		{#if result !== null}<span>{result}</span>{/if}
		{#if kda !== null}<span>{kda}</span>{/if}
		{#if player.queue !== null}<span>{player.queue}</span>{/if}
		{#if date !== null && iso !== null}<time datetime={iso}>{date}</time>{/if}
		<span>{formatLength(player.durationS)}</span>
		{#if player.patch !== null}<span>Patch {player.patch}</span>{/if}
		{#if player.verifiedMatch !== null}
			<span class="verified">
				<span aria-hidden="true">✓</span>
				<!-- The reload is deliberate. The link page sends no referrer, and a client-side
				     navigation keeps that document, so Sign out on /match/[id] would post with
				     `Origin: null` and Kit would refuse it with 403. The header nav reloads for the same reason. -->
				{#if player.verifiedMatch.matchId !== null}
					<a href="/match/{player.verifiedMatch.matchId}" data-sveltekit-reload>Verified match</a>
				{:else}
					Verified match
				{/if}
			</span>
		{/if}
		{@render factsExtra?.()}
	</p>
	{@render afterFacts?.()}

	{#if player.video !== null}
		<!-- svelte-ignore a11y_media_has_caption (a game recording has no captions) -->
		<video bind:this={video} controls playsinline poster={player.video.posterUrl ?? undefined} preload="metadata" src={initialSrc}>
			Your browser cannot play this video.
		</video>
		{#if player.isCustom}
			<p>{CUSTOM_NO_STATS}</p>
		{/if}
		<AdvantageGraph
			points={player.advantage.points}
			own={player.advantage.own}
			side={player.advantage.side}
			durationS={player.durationS}
			initial={player.advantage.metric}
			startS={player.startS}
			currentTimeS={now}
			onseek={seekGraph}
		/>
		<p class="keys">
			Keyboard: Space plays or pauses, ← and → go back or forward 5 s, [ and ] go to your
			previous or next kill, death or assist, d and D to your previous or next death, f is
			fullscreen, m mutes.
		</p>
		{#if lost}
			<p role="alert">{PLAYBACK_LOST}</p>
		{/if}
		{#if player.timeline.length > 0}
			<ol class="markers">
				{#each player.timeline as item, i (i)}
					<li>
						<a href={`?t=${Math.floor(item.videoTimeS)}`} onclick={(event) => seek(event, item.videoTimeS)}
							>{item.label} {formatLength(item.videoTimeS)}</a
						>
					</li>
				{/each}
			</ol>
		{/if}
	{:else}
		<p>{statusLine(player.status) ?? 'Unavailable'}</p>
	{/if}

	{@render afterPlayback?.()}

	{#if player.reviewNote !== null}
		<p>{player.reviewNote}</p>
	{/if}

	{#if player.match !== null}
		<MatchStats match={player.match} />
	{/if}

	{#if player.statsSource !== null}
		<p class="source">{player.statsSource}</p>
	{/if}
</div>

<style>
	.player {
		overflow-wrap: anywhere;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
	}
	.player :global(video) {
		display: block;
		width: 100%;
		max-width: 64rem;
		height: auto;
		margin-bottom: 1rem;
	}
	.keys {
		margin: 0 0 1rem;
	}
	.markers {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		list-style: none;
		margin: 0 0 1rem;
		padding: 0;
	}
</style>

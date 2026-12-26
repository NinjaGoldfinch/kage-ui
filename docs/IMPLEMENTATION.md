# Implementation

The task list for `kage-ui`. It starts from the seed commit, which holds the toolchain and the
gate. Decided in kage-plan's ADR 0020.

## How to use this file

- **A task is one heading with boxes under it.** One task per branch and per pull request.
  Tick its boxes in the same change that completes them.
- **A box is done when it is true on `main`,** behind the gate.
- Tasks are listed in the order they should be done. "After" names what must be merged
  first. "Checked by: the gate" means `just check`, on any machine, the factory's included.
- If a task cannot be done as written, or the code disagrees with it, do not quietly pick
  one. Say so in the plan you propose.

## Not for an agent

- The seed commit, the repository settings, the GitHub App and the factory project.
- Adding or bumping a dependency, and tagging a release.
- Adopting a tag in either app. Each app's own task list holds that work.

# U0 — The first version

## U-01 The timeline logic

Read: `port/kage-recorder/src/lib/timeline/{graph,clusters,markers,window,navigate}.ts` and
their tests, `port/kage-recorder/src/format.ts` (`formatTime`, `formatClock`),
`port/kage-recorder/src/lib/review/tints.ts`, `port/kage-recorder/src/types.ts`; for what
the web app does differently, `port/kage-api-web/web/src/lib/graph.ts` and
`port/kage-api-web/web/src/lib/server/riot-timeline.ts`.
After: the seed. Checked by: the gate.

The recorder's pure timeline modules move here, unchanged in behaviour, with their tests,
and stop depending on the recorder's rows. Each app then maps its own data to a few small
types. The recorder's version is the base; where the web app's port differs, the recorder
wins, apart from what the boxes below take from the web app.

- [x] `src/lib/timeline/types.ts` exports `Side` (`'blue' | 'red'`), `TimelineMarker`
      (`{ kind: string; videoTimeS: number; label?: string; payload?: Readonly<Record<string, unknown>> }`),
      `AdvantageSample` (`{ videoTimeS: number; gold: number | null; kills: number | null; cs: number | null }`,
      each value ours minus theirs) and `ViewingWindow`.
- [x] `graph.ts`, `clusters.ts`, `markers.ts`, `window.ts`, `navigate.ts`, `format.ts` and
      `tints.ts` under `src/lib/timeline/` hold the recorder's functions and constants, typed
      on those types: a function over markers is generic over `T extends TimelineMarker`
      and returns the caller's own objects.
- [x] Not moved, because they read the recorder's own capture: `ourSide`,
      `measureGameStart`, `measureGameEnd`, `unreadableAtEnd`, `metricValue` over a
      `SampleRow`, and everything in `events.ts` and `stem.ts`. `graphView` and `metricAt`
      take the `Side | null` as an argument in place of reading it from the samples.
- [x] `sideFromTeam(team)` maps `'ORDER'`, `'blue'`, `100` to `'blue'` and `'CHAOS'`,
      `'red'`, `200` to `'red'`, anything else to `null`.
- [x] `MetricKey` is `'none' | 'gold' | 'kills' | 'cs'`. Every message text and threshold is
      the recorder's.
- [x] `markers.ts` adds the web app's two kinds the recorder lacks, `takedown` and `epic`,
      with an icon and label each; `markerLabel` returns a marker's own `label` when it has
      one, and otherwise reads `payload` as the recorder reads `payload_json` (already
      parsed; a missing or odd payload gives the plain label, never a throw).
- [x] `src/lib/index.ts` exports all of it. No export is a default export.
- [x] Every test of the moved functions in `port/` is in `tests/timeline/`, changed only
      for the new types, plus tests for `sideFromTeam`, the two new kinds, the `label`
      override and a payload that is not an object. `passWithNoTests` is gone from
      `vite.config.ts`.
- [x] `dist/` is rebuilt and committed.

## U-02 The timeline component and the shared utilities

Read: `port/kage-recorder/src/lib/components/review/{Timeline,ReviewIcon,MarkerTimes}.svelte`,
`port/kage-recorder/src/lib/components/review/Timeline.test.ts`,
`port/kage-recorder/src/lib/components/controls/Select.svelte`,
`port/kage-recorder/src/lib/styles/main.css`, `port/kage-recorder/src/test-setup.ts`, and
`port/kage-recorder/docs/frontend.md` from "**Colour.**" to the end of the review page's
list; for the web app's graph, `port/kage-api-web/web/src/lib/AdvantageGraph.svelte` and
`PlayerView.svelte`.
After: U-01. Checked by: the gate.

- [x] `src/lib/utilities.css` holds the recorder's `@utility` blocks `card`, `control`,
      `raised-ring`, `chip`, `btn`, `btn-primary`, `btn-secondary`, `btn-ghost`,
      `btn-danger`, `btn-armed` and `segmented`, unchanged. It imports nothing: the app
      imports Tailwind and `ninja-design` first (README). `package.json` exports it as
      `./utilities.css`.
- [x] A `server` test compiles `utilities.css` after Tailwind and `ninja-design/theme.css`
      with `@tailwindcss/node`'s `compile` and checks every utility above is emitted and
      every `var(--color-…)` it uses is a `ninja-design` token.
- [x] `Timeline.svelte`, `ReviewIcon.svelte`, `MarkerTimes.svelte` and `Select.svelte` move
      to `src/lib/components/`, on U-01's types and modules. Their look does not change.
- [x] `Timeline` takes `markers`, `samples`, `side`, `metric`, `window` and `currentTimeS`;
      `onmetric`, `onseek`, `onscrub` and `onscrubstart` are optional, and without them it
      draws no control that does nothing. The recorder's notes are not here: an optional
      `layer` snippet, given `fraction(videoTimeS)`, is drawn where the notes were.
- [x] Rendered on the server, `Timeline` draws the curve, the ruler and every shown marker.
      Until the track has been measured it lays markers out for an assumed width, a named
      constant, so the server's markup and the first client render agree.
- [x] Each component has a `server` test (`render` from `svelte/server`) and the recorder's
      `Timeline.test.ts` cases run as `*.dom.test.ts`, with its `resizeTo` helper in
      `tests/support/`.
- [x] Nothing in `src/lib/components/` reads `window`, `document` or a size outside an
      effect, `onMount` or a handler, and a test fails if a component is rendered on the
      server with `globalThis.window` undefined and throws.
- [x] `svelte-check` in the `check` script runs with `--fail-on-warnings`.
- [x] `port/` is deleted, and `CLAUDE.md` no longer names it.
- [x] `dist/` is rebuilt and committed.

# U1 — What the web app needs

## U-03 Your own stats, a link picker and a slider

Read: kage-api `web/src/lib/graph.ts` and `AdvantageGraph.svelte` at 5d0b177. After: U-02. Checked by: the gate.

- [x] `OwnSample` and the `my-gold`, `my-cs` and `my-level` metrics: one line on a 0-to-max scale that needs no side.
- [x] `availableMetrics`, `defaultMetric` and `valueText`.
- [x] `Timeline` takes `own`, and `metricHref` for a picker of links that works without script.
- [x] With `onseek`, the track is a `role="slider"` with a value text.
- [x] SVG ids are unique per instance.
- [x] With `own` and `metricHref` left out, everything U-02 pinned behaves as before.

# U2 — Fixes from use

## U-04 The timeline at phone width

After: U-03. Checked by: the gate, and a render at 360 px in the review.

- [x] The head wraps: below the width both need, the metric picker moves under the figures and the legend, and neither is squeezed.
- [x] Ruler labels are spaced by the measured track width, at least `RULER_LABEL_MIN_PX` apart, and only a label near an end is pinned to it.
- [x] A marker glyph near either end of the track is drawn whole.

# U3 — What the recorder needs

## U-05 The recorder's timeline rules

What the recorder's own timeline had and this package's did not, so that the recorder can
draw this one. After: U-04. Checked by: the gate. A changed look, so a minor version: the web
app gets it when its tag is bumped.

- [x] Our team is always `team-blue` and the enemy always `team-red`, in the graph and in
      `markerTint`, whichever side of the map was played. The legend is gone. `side` still
      decides whether a difference is drawn.
- [x] The two figures in the heading take `team-blue` above zero, `team-red` below and
      `text-2` at zero (`figureTint`). The player's own figures have no sign and keep `text`.
- [x] A marker pressed with a pointer lets go of focus; one pressed with Enter keeps it.
- [x] `layer` is also given `showTip(key, videoTimeS)` and `hideTip(event)`, which open the
      markers' own tooltip over a pin, and `layerTip` draws what it says for that key.
- [x] The ruler's figures have the same room below them as between them and the strip's top
      line, and the first and last labels no longer touch the track's ends. The track keeps its
      height: the strip is 28 px instead of 24 px, taken from the graph.

# U4 — Fixes from the visual review

## U-06 No markers before the recording has a length

After: U-05. Checked by: the gate.

- [x] While `window.span` is 0 or less the track is drawn empty: no marker glyphs, no curve,
      and the app's `layer` is not drawn.
- [x] Once the window has a length, everything is drawn as before.
- [x] The track keeps its height, and no prop or export changes.

## U-07 The markers in a lane above the graph

After: U-06. Checked by: the gate, and a render at 360 px and a desktop width in the review.
A changed look, so a minor version.

- [x] The markers are drawn in their own 24 px lane at the top of the track, above the graph,
      with a hairline along its bottom. The track grows by those 24 px: the graph and the
      ruler keep their heights.
- [x] The lane is there with or without markers or a curve, so the height does not change with
      the data.
- [x] A cluster's count is beside its icon, not over it. A glyph is whole at both ends of the
      track, and neighbouring glyphs do not overlap: those that would are drawn as one.
- [x] The playhead's time is in the ruler strip, so it does not cover the lane.
- [x] No prop or export changes. `layer` is still drawn over the whole track; an app pins to
      the graph's top edge (`top-6`) or just above the ruler (`bottom-7`), not in the lane.
- [x] With no length, the track is still empty.
- [x] `dom` and `server` tests cover the above.
- [x] `dist/` is rebuilt and committed.

## U-08 A marker can say whose way it went

After: U-07. Checked by: the gate.

- [x] `TimelineMarker` takes an optional `ours`: true, false or `'unknown'`. It wins over the kind's own answer in `markerStyle`, so the glyph, the tooltip and an app's own use of `markerTint` all follow it.
- [x] A marker without `ours` looks exactly as before.

## U-09 The metric picker on one row on a phone

After: U-08. Checked by: the gate, and a render at 360 px and a desktop width in the review.
A changed look, so a minor version.

- [x] When the card is too narrow for the offered metrics on one row, the picker is the
      package's `Select`, labelled "Metric", with the same choices; an unavailable metric is a
      disabled option. When there is room, the picker is as it was.
- [x] The width is measured from what the offered metrics need, so four metrics can keep the
      row where seven would not.
- [x] Choosing an option does what pressing the item does: `onmetric` is called when given;
      with `metricHref` alone, the link is followed by a click an app's router can take.
- [x] The server draws the row, as links with `metricHref`, and reads no browser global or
      size. The swap happens only once the width is measured, and does not flicker.
- [x] No prop or export changes.
- [x] `dom` and `server` tests cover the above.
- [x] `dist/` is rebuilt and committed.

## U-10 A long note's tooltip does not scroll the page sideways

After: U-09. Checked by: the gate, and a render at 360 px in the review.

- [x] The tooltip is never wider than the timeline it belongs to, and never wider than it can
      be now.
- [x] Text too long for that width wraps, including a long word with no spaces, and nothing
      is cut off. A tooltip that then grows too tall scrolls, as a long marker list does now.
- [x] A tooltip whose text already fits looks as it does now, and is placed as now.
- [x] No prop or export changes.
- [x] `dom` and `server` tests cover the above.
- [x] `dist/` is rebuilt and committed.

# U5 — Keeping the two apps level

## U-11 One list of the player's features

After: U-10. Checked by: the gate.

The package names the features of the player page, and each app says which it has. A new name
fails an app's type check until that app has marked it. The names are here; the marks are in
the apps.

- [x] `src/lib/features.ts` exports `PLAYER_FEATURES`, a constant object from a feature's id to
      one plain line saying what it does: `timeline`, `event-dots`, `event-list`,
      `event-filter`, `event-bursts`, `event-jumps`, `key-help`, `scoreboard`,
      `playback-speed`, `hiding-controls`, `opens-at-game`, `volume-memory`, `loading-sign`,
      `link-to-moment`, `theatre-mode`, `timed-notes` and `audio-tracks`.
- [x] It exports the types `PlayerFeature` (an id), `FeatureMark`
      (`'on' | 'not built' | { off: string }`, where the string is the reason) and
      `PlayerFeatureMarks`, which needs a mark for every id and takes no other.
- [x] `src/lib/index.ts` exports all four. No component reads them, and nothing here says
      which app has a feature.
- [x] A type test, run by the gate, shows that a full set of marks passes and that a missing
      id, an unknown id and an `off` without a reason each fail.
- [x] `README.md` says how an app writes its marks (`satisfies PlayerFeatureMarks`), that a
      feature is listed when either app could have it, and that marks are not read at run time.
- [x] `CLAUDE.md` says the same under "No app knowledge", and says under "Releases" that a
      new, renamed or removed id is a minor version, because each app must then change its marks.
- [x] No existing prop, export or look changes.
- [x] `dist/` is rebuilt and committed.

# U6 — Reading a crowded moment

## U-12 Repeated events are one row, and a marker takes the colour of who got more

After: U-11. Checked by: the gate, and a render at 360 px and a desktop width in the review.
A changed look, so a minor version.

- [x] Within one cluster, events with the same `markerLabel` and the same owner
      (`markerStyle(...).ours`) collapse via `groupMarkers` into one tooltip row placed where
      the first appeared, with a muted `×N` count when more than one and each clock in
      `MarkerTimes` shown as a first-to-last range (`formatTimeRange`).
- [x] The glyph's accessible name lists the same grouped rows with their counts and video
      time ranges.
- [x] `clusterGlyph` counts events with `ours` true against `ours` false (one each, ignoring
      `'unknown'` and unrecognised kinds): a majority gives `team-blue` or `team-red` with the
      highest-priority icon of that majority, an even split gives `text-2` with today's lead
      icon, and neither side counted or `side === null` stays as now.
- [x] The badge number stays the cluster's total; position, clustering and what a press seeks
      to do not change.
- [x] `markerLabel` prefixes objectives and buildings (`dragon`, `baron`, `herald`,
      `voidgrubs`, `epic`, `turret`, `inhibitor`) with `'Lost '` when `ours` is false, and
      with `'Blue side: '` or `'Red side: '` from `TimelineMarker.takenBy` when `ours` is
      `'unknown'`. Kills, deaths, assists, takedowns and an own `label` are unchanged.
- [x] `markerLabel` names elemental dragons from `payload.dragon_type` (`fire`/`infernal`,
      `earth`/`mountain`, `water`/`ocean`, `air`/`cloud`, `hextech`, `chemtech`, any case),
      keeps Elder Dragon and `' (stolen)'`, and leaves unrecognised or missing types as
      `'Dragon'`.
- [x] `groupMarkers`, `clusterGlyph`, `formatTimeRange` (plus `MarkerRow` and `ClusterGlyph`)
      are exported from `src/lib/index.ts`; `leadMarker`, `markerTint` and every existing
      export keep their signatures, and `MarkerTimes` adds only an optional `row` prop.
- [x] `dom` and `server` tests cover the above.
- [x] `dist/` is rebuilt and committed.

## U-13 One clock per row, and side colours when the team is unknown

After: U-12. Checked by: the gate, and a render at 360 px and a desktop width in the review.
A changed look, so a minor version.

- [x] A tooltip row in `Timeline` shows one clock: the game clock, or the video time when
      none of the row's events has a finite `gameTimeS`, drawn and titled as that clock is
      now with the first-to-last range for a grouped row.
- [x] `MarkerTimes` takes an optional `oneClock` boolean prop (default off) that `Timeline`
      passes, while a lone `MarkerTimes` still shows both clocks.
- [x] A tooltip row whose owner resolves to `'unknown'` and whose events agree on `takenBy`
      gets its icon in that map side's colour (`team-blue` for `'blue'`, `team-red` for
      `'red'`), including when the viewer's `side` is `null`; a grouped row whose events
      disagree on `takenBy` (including when only some have one) stays `text-2`.
- [x] An `'unknown'` row without `takenBy` stays `text-2`, and rows of a known owner and
      unrecognised kinds stay as before (`muted` for unrecognised kinds).
- [x] The glyph stays neutral where U-12 made it so, and `markerTint` and `clusterGlyph`
      keep their signatures and results.
- [x] `markerRowTint(marker, side)` is exported from `src/lib/index.ts` as a pure function
      for an app's own event list.
- [x] Comments in `Timeline.svelte`, `markers.ts` and `types.ts` reflect the one-clock
      tooltip and the map-side exception for unknown-owner list and tooltip rows.
- [x] `dom` and `server` tests cover the above.
- [x] `dist/` is rebuilt and committed.

## U-14 The gold swing around a moment

After: U-13. Checked by: the gate.

- [x] `goldSwing(samples, side, timesS)` in `src/lib/timeline/graph.ts` returns the gold of
      the first reading strictly after the latest event minus the gold of the last reading
      strictly before the earliest, in video time order, without flipping by `side` and
      ignoring any event order in `timesS`.
- [x] Readings whose gold is `null` or not a finite number are skipped, using the next one
      out; an event on a reading uses the readings either side of it.
- [x] Returns `null` (never `0`) when `side` is `null`, `timesS` is empty, either reading is
      missing, or either reading is more than `GOLD_READING_MAX_GAP_S` (`90` seconds,
      inclusive) from its event; returns `0` when both readings are known and equal.
- [x] `GOLD_READING_MAX_GAP_S` and `goldSwing` are exported from `src/lib/index.ts`.
- [x] No prop, existing export or look changes.
- [x] Unit and export tests cover the above.
- [x] `dist/` is rebuilt and committed.

## U-15 The gold swing in the tooltip

After: U-14. Checked by: the gate, and a render at 360 px and a desktop width in the review.
A changed look, so a minor version.

- [x] A marker or cluster tooltip shows a `.tooltip-gold` line after the event rows, separated
      by a `border` hairline, with `"Gold swing"` in `muted` on the left and
      `goldSwing(samples, side, cluster.map((m) => m.videoTimeS))` formatted with
      `METRIC_META.gold.format` and coloured with `TINT[figureTint(value)]` in `tabular-nums`
      on the right (sign always printed).
- [x] When `goldSwing` returns `null`, nothing is drawn (no dash, no `0` and no empty border);
      a real `0` is drawn as `0` in `text-2`.
- [x] The line does not depend on the chosen `metric`, so it shows with Kills, CS, own metrics
      and Off as well.
- [x] Both the button and plain forms of a marker glyph append `; gold swing <value>` to their
      `aria-label` when known, and omit it when `null`.
- [x] A pin's `layerTip` tooltip, the markers' counts, colours and places, and what a press
      seeks to do not change; it fits at 360 px wide.
- [x] No prop or export changes.
- [x] `dom` and `server` tests cover the above.
- [x] `dist/` is rebuilt and committed.


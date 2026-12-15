# Implementation

The task list for `kage-ui`. It starts from the seed commit, which holds the toolchain, the
gate and, in `port/`, copies of the code being moved in. Decided in kage-plan's ADR 0020.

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

- [ ] `src/lib/timeline/types.ts` exports `Side` (`'blue' | 'red'`), `TimelineMarker`
      (`{ kind: string; videoTimeS: number; label?: string; payload?: Readonly<Record<string, unknown>> }`),
      `AdvantageSample` (`{ videoTimeS: number; gold: number | null; kills: number | null; cs: number | null }`,
      each value ours minus theirs) and `ViewingWindow`.
- [ ] `graph.ts`, `clusters.ts`, `markers.ts`, `window.ts`, `navigate.ts`, `format.ts` and
      `tints.ts` under `src/lib/timeline/` hold the recorder's functions and constants, typed
      on those types: a function over markers is generic over `T extends TimelineMarker`
      and returns the caller's own objects.
- [ ] Not moved, because they read the recorder's own capture: `ourSide`,
      `measureGameStart`, `measureGameEnd`, `unreadableAtEnd`, `metricValue` over a
      `SampleRow`, and everything in `events.ts` and `stem.ts`. `graphView` and `metricAt`
      take the `Side | null` as an argument in place of reading it from the samples.
- [ ] `sideFromTeam(team)` maps `'ORDER'`, `'blue'`, `100` to `'blue'` and `'CHAOS'`,
      `'red'`, `200` to `'red'`, anything else to `null`.
- [ ] `MetricKey` is `'none' | 'gold' | 'kills' | 'cs'`. Every message text and threshold is
      the recorder's.
- [ ] `markers.ts` adds the web app's two kinds the recorder lacks, `takedown` and `epic`,
      with an icon and label each; `markerLabel` returns a marker's own `label` when it has
      one, and otherwise reads `payload` as the recorder reads `payload_json` (already
      parsed; a missing or odd payload gives the plain label, never a throw).
- [ ] `src/lib/index.ts` exports all of it. No export is a default export.
- [ ] Every test of the moved functions in `port/` is in `tests/timeline/`, changed only
      for the new types, plus tests for `sideFromTeam`, the two new kinds, the `label`
      override and a payload that is not an object. `passWithNoTests` is gone from
      `vite.config.ts`.
- [ ] `dist/` is rebuilt and committed.

## U-02 The timeline component and the shared utilities

Read: `port/kage-recorder/src/lib/components/review/{Timeline,ReviewIcon,MarkerTimes}.svelte`,
`port/kage-recorder/src/lib/components/review/Timeline.test.ts`,
`port/kage-recorder/src/lib/components/controls/Select.svelte`,
`port/kage-recorder/src/lib/styles/main.css`, `port/kage-recorder/src/test-setup.ts`, and
`port/kage-recorder/docs/frontend.md` from "**Colour.**" to the end of the review page's
list; for the web app's graph, `port/kage-api-web/web/src/lib/AdvantageGraph.svelte` and
`PlayerView.svelte`.
After: U-01. Checked by: the gate.

- [ ] `src/lib/utilities.css` holds the recorder's `@utility` blocks `card`, `control`,
      `raised-ring`, `chip`, `btn`, `btn-primary`, `btn-secondary`, `btn-ghost`,
      `btn-danger`, `btn-armed` and `segmented`, unchanged. It imports nothing: the app
      imports Tailwind and `ninja-design` first (README). `package.json` exports it as
      `./utilities.css`.
- [ ] A `server` test compiles `utilities.css` after Tailwind and `ninja-design/theme.css`
      with `@tailwindcss/node`'s `compile` and checks every utility above is emitted and
      every `var(--color-…)` it uses is a `ninja-design` token.
- [ ] `Timeline.svelte`, `ReviewIcon.svelte`, `MarkerTimes.svelte` and `Select.svelte` move
      to `src/lib/components/`, on U-01's types and modules. Their look does not change.
- [ ] `Timeline` takes `markers`, `samples`, `side`, `metric`, `window` and `currentTimeS`;
      `onmetric`, `onseek`, `onscrub` and `onscrubstart` are optional, and without them it
      draws no control that does nothing. The recorder's notes are not here: an optional
      `layer` snippet, given `fraction(videoTimeS)`, is drawn where the notes were.
- [ ] Rendered on the server, `Timeline` draws the curve, the ruler and every shown marker.
      Until the track has been measured it lays markers out for an assumed width, a named
      constant, so the server's markup and the first client render agree.
- [ ] Each component has a `server` test (`render` from `svelte/server`) and the recorder's
      `Timeline.test.ts` cases run as `*.dom.test.ts`, with its `resizeTo` helper in
      `tests/support/`.
- [ ] Nothing in `src/lib/components/` reads `window`, `document` or a size outside an
      effect, `onMount` or a handler, and a test fails if a component is rendered on the
      server with `globalThis.window` undefined and throws.
- [ ] `svelte-check` in the `check` script runs with `--fail-on-warnings`.
- [ ] `port/` is deleted, and `CLAUDE.md` no longer names it.
- [ ] `dist/` is rebuilt and committed.

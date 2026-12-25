# kage-ui

Kage's shared Svelte 5 components, the pure logic behind them and Kage's Tailwind 4
utilities, used by the recorder's window and by the web app on kagerec.gg. The tokens
(colours, fonts, sizes) are [`ninja-design`](https://github.com/NinjaGoldfinch/ninja-design)'s;
this package depends on it.

## Use it

Pin a tag:

```sh
npm install github:NinjaGoldfinch/kage-ui#v0.1.0
```

The app needs Svelte 5 and Tailwind 4 (peer dependencies). In its entry stylesheet:

```css
@import 'tailwindcss';
@import 'ninja-design/theme.css';
@import 'ninja-design/base.css' layer(base);
@import 'kage-ui/utilities.css';
/* Tailwind skips node_modules: name kage-ui's built files so their classes are generated. */
@source '../node_modules/kage-ui/dist';
```

Adjust the `@source` path to where the stylesheet sits. Load IBM Plex Sans and IBM Plex
Mono (400 and 500) as `ninja-design`'s README says.

## Mark the player's features

`kage-ui` names the features of the player page in `PLAYER_FEATURES`, and each app keeps
its own marks. A feature is listed here when either app could have it. Each app writes one
object literal ending in `satisfies PlayerFeatureMarks`, without spreading another object
into it, so that a missing or unknown id fails its type check. The three kinds of mark are
`'on'`, `'not built'` and `{ off: 'reason' }`.

Marks are not read at run time: they are a record for people and the type checker, not a
switch.

Example (the remaining ids from `PLAYER_FEATURES` are elided):

```ts
import type { PlayerFeatureMarks } from 'kage-ui';

export const PLAYER_MARKS = {
	timeline: 'on',
	'event-dots': 'on',
	'event-list': 'not built',
	'event-filter': { off: 'Only one event kind is shown here' }
	// ...mark every remaining id in PLAYER_FEATURES
} satisfies PlayerFeatureMarks;
```

## Change it

```sh
npm ci
just check        # the gate: types, tests, package, publint, dist is fresh
npm run package   # rebuild dist/ after changing src/, and commit both
```

## Licence

[MIT](LICENSE).

/**
 * Each tint name as the full `var()` it stands for.
 *
 * **Written out, never built from the name.** Tailwind emits a theme variable
 * only when some source file names it in full, so a `var(--color-${tint})`
 * assembled at run time would leave `--color-team-blue` out of the build. This
 * table is the one place the names appear.
 */
import type { TintKey } from './markers.js';
export declare const TINT: Record<TintKey, string>;

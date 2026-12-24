import type { Snippet } from 'svelte';
import { type MetricKey } from '../timeline/graph.js';
import type { AdvantageSample, OwnSample, Side, TimelineMarker, ViewingWindow } from '../timeline/types.js';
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
    layer?: Snippet<[
        {
            fraction: (videoTimeS: number) => number;
            showTip: (key: string | number, videoTimeS: number) => void;
            hideTip: (e: MouseEvent) => void;
        }
    ]> | undefined;
    /** What the tooltip says for a key the layer passed to `showTip`. */
    layerTip?: Snippet<[string | number]> | undefined;
}
declare const Timeline: import("svelte").Component<Props, {}, "">;
type Timeline = ReturnType<typeof Timeline>;
export default Timeline;

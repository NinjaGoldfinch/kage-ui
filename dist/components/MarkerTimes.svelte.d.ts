import type { TimelineMarker } from '../timeline/types.js';
type TimedMarker = TimelineMarker & {
    gameTimeS?: number;
};
type $$ComponentProps = {
    marker: TimedMarker;
    row?: readonly TimedMarker[] | undefined;
    oneClock?: boolean | undefined;
};
declare const MarkerTimes: import("svelte").Component<$$ComponentProps, {}, "">;
type MarkerTimes = ReturnType<typeof MarkerTimes>;
export default MarkerTimes;

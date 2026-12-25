/** Time and number formatting for the timeline. */
export declare function formatTime(seconds: number): string;
/** Formats the span from the smallest to the largest time, or one clock if both match. */
export declare function formatTimeRange(times: readonly number[]): string;
export declare function formatClock(seconds: number): string;
export declare function formatSigned(value: number): string;
export declare function formatSignedGold(value: number): string;

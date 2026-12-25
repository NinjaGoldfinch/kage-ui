/** Time and number formatting for the timeline. */
// `m:ss`: for positions within a VOD, where hours never come up.
export function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
}
/** Formats the span from the smallest to the largest time, or one clock if both match. */
export function formatTimeRange(times) {
    if (times.length === 0)
        return '';
    let min = times[0];
    let max = min;
    for (let i = 1; i < times.length; i++) {
        const t = times[i];
        if (t < min)
            min = t;
        if (t > max)
            max = t;
    }
    const start = formatTime(min);
    const end = formatTime(max);
    return start === end ? start : `${start}–${end}`;
}
// A game's length, as a game length is normally said: "32:14".
export function formatClock(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) {
        return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m}:${s.toString().padStart(2, '0')}`;
}
export function formatSigned(value) {
    return `${value > 0 ? '+' : ''}${Math.round(value)}`;
}
export function formatSignedGold(value) {
    const sign = value > 0 ? '+' : value < 0 ? '-' : '';
    const abs = Math.abs(value);
    return abs >= 1000 ? `${sign}${(abs / 1000).toFixed(1)}k` : `${sign}${Math.round(abs)}`;
}

// Pure formatting for the library page. No server imports: the page runs this
// during hydration too, so it must give the same text on the server and in the browser.

/** A ULID as kage-api writes it. No `m` flag, so a trailing newline does not match. */
export const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

export function isUlid(value: unknown): value is string {
	return typeof value === 'string' && ULID.test(value);
}

const UNITS = ['B', 'kB', 'MB', 'GB', 'TB'];

/** Decimal units (1 kB = 1000 B) with one decimal place; below 1000 a whole number of bytes. */
export function formatBytes(bytes: number): string {
	let value = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
	if (value < 1000) return `${Math.floor(value)} B`;
	let unit = 0;
	// Compare after rounding, so 999_999 is "1.0 MB" and never "1000.0 kB".
	while (unit < UNITS.length - 1 && Number(value.toFixed(1)) >= 1000) {
		value /= 1000;
		unit += 1;
	}
	return `${value.toFixed(1)} ${UNITS[unit]}`;
}

/** Whole seconds, rounded down: `m:ss` under an hour, `h:mm:ss` from an hour. */
export function formatLength(durationS: number): string {
	const total = Number.isFinite(durationS) && durationS > 0 ? Math.floor(durationS) : 0;
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	const ss = String(s).padStart(2, '0');
	if (h === 0) return `${m}:${ss}`;
	return `${h}:${String(m).padStart(2, '0')}:${ss}`;
}

// UTC, because the server cannot know the visitor's time zone.
const DATE = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC'
});

/** The largest time a JavaScript Date holds, in milliseconds either side of the epoch. */
const MAX_DATE_MS = 8.64e15;

function inRange(ms: number): boolean {
	return Number.isFinite(ms) && Math.abs(ms) <= MAX_DATE_MS;
}

/** `6 Dec 2026`, or null for a time a Date cannot hold. */
export function formatDate(ms: number): string | null {
	return inRange(ms) ? DATE.format(ms) : null;
}

const DATE_TIME = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23',
	timeZone: 'UTC'
});

/** `5 Sept 2026, 14:03 UTC`, or null for a time a Date cannot hold. */
export function formatDateTime(ms: number): string | null {
	if (!inRange(ms)) return null;
	const part = (type: string) =>
		DATE_TIME.formatToParts(ms).find((p) => p.type === type)?.value ?? '';
	return `${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')} UTC`;
}

/** ISO 8601 in UTC, or null for a time a Date cannot hold. */
export function isoDate(ms: number): string | null {
	return inRange(ms) ? new Date(ms).toISOString() : null;
}

/** `K / D / A`, or null unless all three are numbers. */
export function formatKda(
	kills: number | null,
	deaths: number | null,
	assists: number | null
): string | null {
	if (kills === null || deaths === null || assists === null) return null;
	return `${kills} / ${deaths} / ${assists}`;
}

/** A status line for a tile that is not ready; null for `ready`. */
export function statusLine(status: string): string | null {
	switch (status) {
		case 'ready':
			return null;
		case 'uploading':
			return 'Uploading';
		case 'failed':
			return 'Upload failed';
		case 'deleting':
			return 'Deleting';
		default:
			return 'Unavailable';
	}
}

export function resultLabel(result: 'win' | 'loss' | null): string | null {
	if (result === 'win') return 'Win';
	if (result === 'loss') return 'Loss';
	return null;
}

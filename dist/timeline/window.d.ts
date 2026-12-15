/**
 * The viewing window: which slice of the file the player treats as the game.
 *
 * Everything here takes the state it reads as arguments, so none of it needs
 * a player or a `<video>` to be exercised.
 *
 * A recording is not the same thing as a game. Capture starts on the loading
 * screen and stops after the end-of-game screen, so the file has a lead-in
 * nobody wants to watch and a tail of post-game UI. The window is what the
 * timeline measures against, what the ruler reads 0:00 at, and what every
 * seek is clamped to.
 */
import type { ViewingWindow } from './types.js';
/**
 * How much of the loading screen to keep in front of the game.
 *
 * Not zero: cutting to the exact frame the clock starts on opens a VOD
 * mid-fade with no sense of where it began. One second, so a trimmed
 * recording and an untrimmed one open at the same place: the alignment is
 * measured from a 1 Hz poll and is only accurate to about that anyway.
 */
export declare const LEAD_IN_S = 1;
/** Below this there is no loading screen worth skipping. */
export declare const MIN_SKIP_S = 3;
/**
 * How much to keep after the last thing the game reported: nothing.
 *
 * Capture outlives the game window, because nothing stops it at the instant
 * the game ends, and a window that no longer exists captures as *black*
 * under WGC, not as a frozen last frame.
 *
 * **Deliberately not the mirror of `LEAD_IN_S`.** A margin was kept here so
 * the final moment could not be clipped by the 1 Hz sample cadence, and two
 * seconds was not enough to stop the VOD ending on black anyway. The two ends
 * are not worth the same: the head margin buys the opening of a game, while
 * everything after the last report is the post-game end screen. Losing up to
 * a second of that costs nothing a person would go back for, and ending on
 * black is a defect people actually notice.
 *
 * `viewingWindow` is untouched by this: a gap wider than `MAX_TAIL_CLIP_S` is
 * still refused, so a stretch with no samples cannot cut real gameplay.
 */
export declare const TAIL_OUT_S = 0;
/**
 * Past this, the gap is not a post-game tail and clipping it would be a
 * guess.
 *
 * The tail is normally 5-15 s: five failed polls at 1 Hz, or up to three
 * times that if the dying game process makes them time out rather than
 * refuse. A much larger gap means something else, most likely a stretch
 * where the game's data answered with something that could not be read,
 * which keeps recording and produces *no samples*, so real gameplay sits
 * after the last one. Cutting there would hide the game.
 *
 * Act on a measured answer, never on a guessed one.
 */
export declare const MAX_TAIL_CLIP_S = 60;
export declare function clamp(value: number, min: number, max: number): number;
/**
 * The slice of `fileEnd` seconds the player shows.
 *
 * **Three ways this declines to clip the tail, and all of them fall back to
 * the end of the file rather than to a guess**: no samples to measure from,
 * a tail already shorter than the margin, or a gap too large to be a
 * post-game tail at all.
 *
 * `fileEnd` must be a finite duration. Callers hold a `<video>` whose
 * `duration` is `NaN` until metadata loads, and passing that through would
 * make every derived number `NaN` silently, so it is refused here with an
 * empty window instead.
 */
export declare function viewingWindow(gameStartsAt: number, gameEndsAt: number | null, fileEnd: number): ViewingWindow;
/** Video time to the position shown to the user, where 0 is the window's start. */
export declare function displayTime(videoTime: number, window: ViewingWindow): number;
/**
 * Fraction across the window, for anything drawn along the timeline.
 *
 * Clamped, so a marker at a position the window excludes is drawn at the edge
 * rather than outside the track.
 */
export declare function windowFraction(videoTime: number, window: ViewingWindow): number;
/** How close to the window's end counts as parked there. */
export declare const END_SLACK_S = 0.05;
/**
 * Where a seek to `videoTimeS` lands, or `null` when there is nowhere to land.
 *
 * Guarded on the window rather than on a duration, which is the same fact read
 * from the other side: the window is empty until the duration is known, and
 * clamping into an empty one would seek to 0 rather than do nothing.
 */
export declare function seekTarget(videoTimeS: number, window: ViewingWindow): number | null;
/**
 * The video time a pointer at `clientX` falls on along a track, or `null` for
 * a track with no width (not laid out, or hidden).
 */
export declare function pointerTime(clientX: number, rect: {
    left: number;
    width: number;
}, window: ViewingWindow): number | null;
/**
 * Whether playback has run to the window's end and should stop there, rather
 * than into the black tail past it.
 *
 * False for a window that is not clipped (its end is the file's end) and for a
 * duration that is not known yet.
 */
export declare function pastWindowEnd(currentTimeS: number, durationS: number, window: ViewingWindow): boolean;
/**
 * Whether the playhead is parked at the window's end, where playing would stop
 * again on the next frame.
 */
export declare function parkedAtEnd(currentTimeS: number, window: ViewingWindow): boolean;

import { FadeIn, FadeInDown, FadeOut, ReduceMotion, SlideInRight, ZoomIn } from "react-native-reanimated";

/*
 * Gentle motion only, and none when the system's Reduce Motion is on: every entering animation here
 * uses ReduceMotion.System, so Reanimated skips it (the view just appears) for people who ask for less motion.
 */

/** A screen or card arriving: a short rise and fade. */
export const rise = (delay = 0) => FadeInDown.duration(380).delay(delay).reduceMotion(ReduceMotion.System);

/** Plain fade, for text and small things. */
export const fade = (delay = 0) => FadeIn.duration(260).delay(delay).reduceMotion(ReduceMotion.System);

export const fadeOut = FadeOut.duration(200).reduceMotion(ReduceMotion.System);

/** A letter sliding in from the side (the join steps, the opened letter). */
export const slideIn = (delay = 0) => SlideInRight.springify().damping(18).delay(delay).reduceMotion(ReduceMotion.System);

/** Something small popping into place (a chip, a postmark). */
export const pop = (delay = 0) => ZoomIn.springify().damping(14).delay(delay).reduceMotion(ReduceMotion.System);

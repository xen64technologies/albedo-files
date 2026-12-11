/*
 * All timing in frames at 30 fps. The hits were measured from public/audio/intro.mp3
 * (spectral-flux onsets): 2.73, 4.33, 7.53, 10.53 (pickup) / 10.73 (big hit), 13.14,
 * 17.14, 20.33, 21.93 s. The music drops away from ~22.6 s.
 */
export const FPS = 30;
export const DURATION = 837; // 27.9 s
export const W = 1920;
export const H = 1080;

export const HIT = {
  flare: 82, // 2.73  the moon's edge flares
  archive: 130, // 4.33  into the archive
  whip1: 226, // 7.53  cut: a folder opens
  whip2: 316, // 10.53 whip starts...
  land2: 322, // 10.73 ...and lands on the big hit: a photo turns to camera
  accent: 370, // 12.33
  fall: 394, // 13.14 everything falls away, the moon rises
  shake: 514, // 17.14
  eye: 610, // 20.33 the eye opens
  pull: 658, // 21.93 pull back into the logo
} as const;

/* the beat grid (0.8 s) inside the archive, for speed ramps */
export const ARCHIVE_BEATS = [130, 154, 178, 226, 250, 274, 298, 322, 346, 370];

export const LOGO = {
  crossfade: [666, 678] as const,
  typeStart: 664,
  filesSlam: 688, // 22.93
  sweep: [692, 716] as const,
  blink: 765, // 25.5
  fadeOut: 813, // last 0.8 s
};

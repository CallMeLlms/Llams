export const asciiDogConfig = {
  /** Glyph cell size in CSS px. Smaller = finer detail, more GPU work. */
  cellSize: 10,
  /**
   * Characters the glyph ramp is picked from: symbols only, no letters or digits. At atlas build
   * each one is measured for real ink coverage in the font; glyphs with no ink are dropped and
   * the rest are sorted by density.
   */
  rampCandidates: " .,:;-~=+*#%@^_!|/\\()[]{}<>?&$\"'`",
  /** How many glyphs the final ramp keeps (a leading space plus evenly spaced densities). */
  rampSize: 13,
  /** Number of dogs, 1..8. */
  dogCount: 4,
  /** Nose-to-tail-tip length of one dog, in glyph cells (capped to 40% of the canvas width). */
  dogLength: 24,
  /** Simulation speed multiplier (1 = calm trot, play-running is about twice as fast). */
  speed: 1,
  /** Chance per second that two wandering dogs start a chase game. */
  playChance: 0.08,
  /** Chance per second, per wandering dog, that it lies down for a few seconds. */
  restChance: 0.03,
  /** Direction the light comes FROM: x (-left/+right), y (+up), z (+toward viewer). */
  lightDir: [-0.7, 0.45, 0.55] as readonly [number, number, number],
  /** Ground shadow offset in cells (x right, y up); point it away from the light. */
  shadowOffset: [1.6, -1.6] as readonly [number, number],
  /** Bottom fraction of the canvas (0..1) that dogs steer away from, for the hero text. */
  textBand: 0.28,
  /** Width in cells of the band where silhouettes dissolve into bayer dither. 0 = hard edge. */
  edgeDither: 0.8,
  /** Frame rate cap for the shared gsap ticker loop. */
  fps: 30,
  /** Device pixel ratio cap. */
  maxDpr: 2,
};

export type AsciiDogConfig = typeof asciiDogConfig;

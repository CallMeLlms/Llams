/** Fisher–Yates permutation of 0..n-1. */
export function shuffled(n: number, random: () => number = Math.random) {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Text shows from the ink peak (progress 0.5) onward. */
export const textVisible = (progress: number) => progress >= 0.5;

/**
 * Ink rule, mirrored in nav-dither-gl.ts's shader. `t` is the dither threshold (~0..1);
 * progress 0 = nothing, 0.5 = full ink, 1 = cleared.
 */
export function inkCovers(t: number, progress: number) {
  return progress < 0.5
    ? t < 2 * progress * 1.1 - 0.05
    : t >= (2 * progress - 1) * 1.1 - 0.05;
}

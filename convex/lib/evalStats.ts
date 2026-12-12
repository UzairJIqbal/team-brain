// Paired-eval statistics. Pure functions so they can be tested on their own.

/** 95% Wilson score interval for k of n, as fractions of 1. */
export function wilson(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / d;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, centre - margin), Math.min(1, centre + margin)];
}

// Abramowitz and Stegun 7.1.26, max error about 1.5e-7.
function erfc(x: number): number {
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    t *
    (0.254829592 +
      t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return y * Math.exp(-x * x);
}

/** McNemar's test with continuity correction. `fixed` and `hurt` are the discordant pairs. */
export function mcnemarP(fixed: number, hurt: number): number {
  const discordant = fixed + hurt;
  if (discordant === 0) return 1;
  const chi = (Math.abs(fixed - hurt) - 1) ** 2 / discordant;
  return Math.min(1, erfc(Math.sqrt(Math.max(0, chi) / 2)));
}

export type PairedTask = { withoutRepeated: boolean; withRepeated: boolean };

export function pairedStats(tasks: PairedTask[]) {
  const total = tasks.length;
  const withoutRepeated = tasks.filter((t) => t.withoutRepeated).length;
  const withRepeated = tasks.filter((t) => t.withRepeated).length;
  const fixed = tasks.filter((t) => t.withoutRepeated && !t.withRepeated).length;
  const hurt = tasks.filter((t) => !t.withoutRepeated && t.withRepeated).length;
  return {
    total,
    withoutRepeated,
    withRepeated,
    fixed,
    hurt,
    same: total - fixed - hurt,
    pValue: mcnemarP(fixed, hurt),
    withoutRange: wilson(withoutRepeated, total),
    withRange: wilson(withRepeated, total),
  };
}

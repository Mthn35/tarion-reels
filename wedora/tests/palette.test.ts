import { expect, it } from 'vitest';
import { dark, light, STATUS, type Theme } from '../src/ui/palettes';

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x! + 0.05) / (y! + 0.05); };
const PAIRS: [keyof Theme, keyof Theme][] = [
  ['ink', 'bg'], ['sub', 'bg'], ['sub', 'surface'], ['ink', 'soft'], ['primary', 'bg'], ['primary', 'primarySoft'], ['onPrimary', 'primary'],
  ['onField', 'field'], ['onFieldSub', 'field'], ['danger', 'dangerSoft'], ['danger', 'bg'], ['good', 'goodSoft'], ['good', 'bg'], ['warnInk', 'warnSoft'],
];
it.each([['açık', light], ['koyu', dark]] as const)('%s temada yazılar okunur', (_, t) => {
  for (const [a, b] of PAIRS) expect([a, b, ratio(t[a] as string, t[b] as string) >= 4.5]).toEqual([a, b, true]);
});
it('beyaz yazılı dolu bloklar okunur', () => {
  for (const k of ['rented', 'sold'] as const) expect(ratio('#FFFFFF', STATUS[k][0])).toBeGreaterThanOrEqual(4.5);
});

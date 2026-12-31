import { useColorScheme } from 'react-native';
import type { DayStatus } from '../domain/availability';
import type { Tone } from '../domain/panels';
import { dark, light, STATUS, TONE, type Theme } from './palettes';

export const FONT = { 400: 'InstrumentSans_400Regular', 500: 'InstrumentSans_500Medium', 600: 'InstrumentSans_600SemiBold', 700: 'InstrumentSans_700Bold' } as const;
export type Weight = keyof typeof FONT;

export type { Theme } from './palettes';
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

export const statusColor = (t: Theme, s: DayStatus) => STATUS[s][t.dark ? 1 : 0];
export const toneColor = (t: Theme, tone: Tone) => statusColor(t, TONE[tone]);

/** Üzerine beyaz yazı gelen dolu bloklar; iki temada da okunur kalması için koyu ton. */
export const solidStatus = (s: DayStatus) => STATUS[s][0];

const COLOURS: Record<string, string> = {
  beyaz: '#FBFAF7', 'kırık beyaz': '#F3ECDD', ekru: '#EFE4CC', krem: '#F1E6CF', siyah: '#2A2730', lacivert: '#24346B', mavi: '#3F78C9', 'buz mavisi': '#BFDDEB',
  kırmızı: '#C5283D', bordo: '#7A1F33', pembe: '#EE9DB5', pudra: '#E8C3BC', fuşya: '#C92C7E', mor: '#6C3F97', lila: '#C3A9DD', yeşil: '#3C8A56', zümrüt: '#0F7A5C',
  mint: '#A8DCC5', haki: '#7C7A4C', altın: '#CDA85A', gümüş: '#C3C6CC', gri: '#8E8E95', bronz: '#A3744A', kahverengi: '#6E4A33', turuncu: '#E0793A', sarı: '#EBC84B', hardal: '#C89A2B',
};
export const COLOUR_NAMES = Object.keys(COLOURS).map((c) => c[0]!.toLocaleUpperCase('tr') + c.slice(1));
export const garmentColour = (name: string) => COLOURS[name.trim().toLocaleLowerCase('tr')] ?? '#B9A6BE';

import { useColorScheme } from 'react-native';
import type { DayStatus } from '../domain/availability';

export const FONT = { 400: 'InstrumentSans_400Regular', 500: 'InstrumentSans_500Medium', 600: 'InstrumentSans_600SemiBold', 700: 'InstrumentSans_700Bold' } as const;
export type Weight = keyof typeof FONT;

const light = {
  dark: false,
  bg: '#FFFFFF', surface: '#F6F2F7', line: '#E5DCE7', ink: '#22132A', sub: '#6B5C70',
  primary: '#5C1F54', onPrimary: '#FFFFFF', primarySoft: '#F3E4F0',
  field: '#5C1F54', onField: '#FFFFFF', onFieldSub: '#E5C9E0', fieldLine: '#7E4176',
  danger: '#B4233F', dangerSoft: '#FCE8EC', good: '#1E7A4A', goodSoft: '#E3F4EA', warnInk: '#8A5200', warnSoft: '#FDF0DA',
  scrim: 'rgba(34,19,42,0.45)',
};
export type Theme = typeof light;
const dark: Theme = {
  dark: true,
  bg: '#17101A', surface: '#241A28', line: '#3A2C3F', ink: '#F7F0F8', sub: '#B8A8BC',
  primary: '#E3A0D8', onPrimary: '#2C1028', primarySoft: '#3D2239',
  field: '#3B1636', onField: '#FFFFFF', onFieldSub: '#DDBDD7', fieldLine: '#64385D',
  danger: '#FF8FA3', dangerSoft: '#43202A', good: '#7FD6A4', goodSoft: '#1B3827', warnInk: '#F2BE6B', warnSoft: '#3F2E14',
  scrim: 'rgba(0,0,0,0.6)',
};
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

/** Sıra ve renkler renk körlüğü denetiminden geçti; yine de her durum yazısıyla birlikte gösterilir. */
const STATUS: Record<DayStatus, [string, string]> = {
  free: ['#1E7A4A', '#4DBB80'],
  rented: ['#C8324F', '#E2566F'],
  cargo: ['#2F66D0', '#4F86EA'],
  prep: ['#0E8F86', '#1FA39A'],
  care: ['#C07A0A', '#C4841D'],
  sold: ['#7B6F80', '#93869A'],
};
export const statusColor = (t: Theme, s: DayStatus) => STATUS[s][t.dark ? 1 : 0];

/** Üzerine beyaz yazı gelen dolu bloklar; iki temada da okunur kalması için koyu ton. */
export const solidStatus = (s: DayStatus) => STATUS[s][0];

const COLOURS: Record<string, string> = {
  beyaz: '#FBFAF7', 'kırık beyaz': '#F3ECDD', ekru: '#EFE4CC', krem: '#F1E6CF', siyah: '#2A2730', lacivert: '#24346B', mavi: '#3F78C9', 'buz mavisi': '#BFDDEB',
  kırmızı: '#C5283D', bordo: '#7A1F33', pembe: '#EE9DB5', pudra: '#E8C3BC', fuşya: '#C92C7E', mor: '#6C3F97', lila: '#C3A9DD', yeşil: '#3C8A56', zümrüt: '#0F7A5C',
  mint: '#A8DCC5', haki: '#7C7A4C', altın: '#CDA85A', gümüş: '#C3C6CC', gri: '#8E8E95', bronz: '#A3744A', kahverengi: '#6E4A33', turuncu: '#E0793A', sarı: '#EBC84B', hardal: '#C89A2B',
};
export const COLOUR_NAMES = Object.keys(COLOURS).map((c) => c[0]!.toLocaleUpperCase('tr') + c.slice(1));
export const garmentColour = (name: string) => COLOURS[name.trim().toLocaleLowerCase('tr')] ?? '#B9A6BE';

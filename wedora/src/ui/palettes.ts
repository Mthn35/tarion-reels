import type { DayStatus } from '../domain/availability';
import type { Tone } from '../domain/panels';

/** Kırmızı, Wedora logosunun rengidir (#D10D2A). */
export const light = {
  dark: false,
  bg: '#FFFFFF', surface: '#F7F4F4', line: '#E8DFE1', ink: '#23171A', sub: '#6B5C5F',
  primary: '#D10D2A', onPrimary: '#FFFFFF', primarySoft: '#FDEBED', soft: '#F1EBEC',
  field: '#D10D2A', onField: '#FFFFFF', onFieldSub: '#FFEDEF', fieldLine: '#DF3D55',
  danger: '#A50E24', dangerSoft: '#FBE6E9', good: '#1E7A4A', goodSoft: '#E3F4EA', warnInk: '#8A5200', warnSoft: '#FDF0DA',
  scrim: 'rgba(35,23,26,0.45)',
};
export type Theme = typeof light;
export const dark: Theme = {
  dark: true,
  bg: '#171113', surface: '#241B1D', line: '#3D2F32', ink: '#F9F2F3', sub: '#BDAFB2',
  primary: '#FF7384', onPrimary: '#2D050C', primarySoft: '#42191F', soft: '#33272A',
  field: '#9E0A20', onField: '#FFFFFF', onFieldSub: '#FFD3D9', fieldLine: '#B4273D',
  danger: '#FF9AA6', dangerSoft: '#471D24', good: '#7FD6A4', goodSoft: '#1B3827', warnInk: '#F2BE6B', warnSoft: '#3F2E14',
  scrim: 'rgba(0,0,0,0.6)',
};

/** Marka kırmızısı düğmelere ayrıldığı için "Kirada" mor. Sıra ve renkler renk körlüğü denetiminden geçti; her durum yine yazısıyla gösterilir. */
export const STATUS: Record<DayStatus, [string, string]> = {
  free: ['#1E7A4A', '#4DBB80'],
  rented: ['#6B3FA8', '#9A74D8'],
  cargo: ['#1F86D6', '#4A9FE6'],
  prep: ['#12876B', '#17917A'],
  care: ['#C07A0A', '#C9891F'],
  sold: ['#766A6D', '#93868A'],
};
export const TONE: Record<Tone, DayStatus> = { new: 'cargo', hold: 'care', work: 'prep', busy: 'rented', done: 'free', off: 'sold' };

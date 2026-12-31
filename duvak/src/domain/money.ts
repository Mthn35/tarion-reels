import type { Kurus } from './types';

/** 1250000 -> '12.500 ₺'. Kuruş yalnızca varsa yazılır. Intl kullanılmaz: Hermes sürümleri farklı biçimliyor. */
export const money = (k: Kurus): string => {
  const abs = Math.abs(Math.round(k));
  const lira = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  const rest = abs % 100;
  return `${k < 0 ? '−' : ''}${lira}${rest ? `,${String(rest).padStart(2, '0')}` : ''} ₺`;
};

/** '12.500', '12500,50', '12.500,5 ₺' -> kuruş. Okunamazsa null. */
export const parseMoney = (text: string): Kurus | null => {
  const t = text.replace(/[₺\s]|TL/gi, '');
  if (!t) return 0;
  if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d{0,2})?$/.test(t)) return null;
  const [lira, frac = ''] = t.replace(/\./g, '').split(',');
  const value = +lira! * 100 + +frac.padEnd(2, '0');
  return Number.isSafeInteger(value) ? value : null;
};

/** Giriş kutusunda gösterilecek hali. */
export const moneyInput = (k: Kurus): string => (k ? money(k).replace(' ₺', '') : '');
export const sum = <T>(items: readonly T[], f: (item: T) => number): number => items.reduce((n, item) => n + f(item), 0);

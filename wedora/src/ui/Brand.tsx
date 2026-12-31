import Svg, { Path } from 'react-native-svg';
import type { PanelKey } from '../domain/types';
import { Building, Camera, Party, Plane, Scissors } from './icons';
import logo from './logo.json';

/** Müşterinin logosundan çizime çevrildi; oranları değiştirme. */
export const LogoMark = ({ color, width }: { color: string; width: number }) => (
  <Svg width={width} height={(width * logo.mark.h) / logo.mark.w} viewBox={`0 0 ${logo.mark.w} ${logo.mark.h}`} accessibilityLabel="Wedora">
    <Path d={logo.mark.d} fill={color} fillRule="evenodd" />
  </Svg>
);
export const LogoWord = ({ color, width }: { color: string; width: number }) => (
  <Svg width={width} height={(width * logo.word.h) / logo.word.w} viewBox={`0 0 ${logo.word.w} ${logo.word.h}`} accessibilityLabel="Wedora App">
    <Path d={logo.word.d} fill={color} fillRule="evenodd" />
  </Svg>
);

const GOWN = 'M24 9 26 19Q30 23 34 19L36 9 38 22Q36 29 37 33 47 54 55 73 30 80 5 73 13 54 23 33 24 29 22 22ZM23 33Q30 37 37 33M27 42Q22 58 19 73M33 42Q38 58 41 73';
export function PanelIcon({ panel, color, size = 28 }: { panel: PanelKey; color: string; size?: number }) {
  if (panel === 'gelinlik')
    return <Svg width={size} height={size} viewBox="-8 4 76 76"><Path d={GOWN} fill="none" stroke={color} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" /></Svg>;
  const Icon = { salon: Building, foto: Camera, organizasyon: Party, kuafor: Scissors, balayi: Plane }[panel];
  return <Icon size={size} color={color} />;
}

const loop = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
/** Bugün ekranının kırmızı başlığındaki çizgiler; her panelin kendi deseni var. */
const ART: Record<PanelKey, string> = {
  gelinlik: loop(9, (i) => `M${300 + i * 5} -10C${250 + i * 14} 70 ${150 + i * 26} 120 ${90 + i * 42} 260`),
  salon: loop(7, (i) => { const r = 26 + i * 27; return `M${330 - r} 270V${175 - i * 4}A${r} ${r * 1.15} 0 0 1 ${330 + r} ${175 - i * 4}V270`; }),
  foto: `${loop(4, (i) => { const r = 70 + i * 34; return `M${325 - r} 100A${r} ${r} 0 1 0 ${325 + r} 100A${r} ${r} 0 1 0 ${325 - r} 100`; })}${loop(8, (i) => { const a = (i * Math.PI) / 4; const b = a + 1.9; return `M${(325 + 172 * Math.cos(a)).toFixed(1)} ${(100 + 172 * Math.sin(a)).toFixed(1)}L${(325 + 70 * Math.cos(b)).toFixed(1)} ${(100 + 70 * Math.sin(b)).toFixed(1)}`; })}`,
  organizasyon: loop(4, (row) => { const y = -6 + row * 52; return `M60 ${y}Q150 ${y + 74} 240 ${y}T420 ${y}${loop(9, (i) => { const u = (i + 0.5) / 9; const x = 60 + u * 360; const k = (u * 2) % 1; const dip = (u < 0.5 ? 1 : -1) * 148 * k * (1 - k); const cy = y + dip + 9; return `M${(x - 5).toFixed(1)} ${cy.toFixed(1)}a5 5 0 1 0 10 0a5 5 0 1 0 -10 0`; })}`; }),
  kuafor: loop(10, (i) => `M${220 + i * 22} -10C${150 + i * 24} 50 ${330 + i * 14} 120 ${200 + i * 24} 180S${240 + i * 20} 250 ${230 + i * 22} 280`),
  balayi: loop(8, (row) => { const y = 24 + row * 30; return `M${120 - row * 14} ${y}${loop(9, () => 'q18 -20 36 0t36 0')}`; }),
};
export const HeaderArt = ({ panel, color }: { panel: PanelKey; color: string }) => (
  <Svg style={{ position: 'absolute', right: 0, top: 0 }} width={420} height={260} viewBox="0 0 420 260">
    <Path d={ART[panel]} stroke={color} strokeWidth={1.2} fill="none" />
  </Svg>
);

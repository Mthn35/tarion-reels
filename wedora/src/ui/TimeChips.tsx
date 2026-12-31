import { useRef } from 'react';
import { ScrollView, type ScrollViewInstance } from 'react-native';
import { minutesOf, timeOf } from '../domain/dates';
import { Chip, ChipScroll, GAP, T } from './kit';
import { useTheme } from './theme';

const FIRST = 7 * 60;
const HOURS = Array.from({ length: 32 }, (_, i) => timeOf(FIRST + i * 30));
const LENGTHS = [15, 30, 45, 60, 75, 90, 120, 180, 240, 360, 480];
const length = (n: number) => {
  const h = Math.floor(n / 60);
  return [h && `${h} saat`, n % 60 && `${n % 60} dk`].filter(Boolean).join(' ');
};

export function TimeChips({ time, minutes, onTime, onMinutes }: { time: string; minutes: number; onTime: (t: string) => void; onMinutes: (n: number) => void }) {
  const t = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const placed = useRef(false);
  /** Açılışta seçili saat görünsün; sonra kullanıcı nereye kaydırdıysa orada kalsın. */
  const place = (width: number) => {
    if (placed.current || !width) return;
    placed.current = true;
    const at = Math.max(0, (minutesOf(time) - FIRST) / 30 - 1);
    scroll.current?.scrollTo({ x: (at / HOURS.length) * width, animated: false });
  };
  return (
    <>
      <T s={14} w={500} c={t.sub}>Saat</T>
      <ScrollView ref={scroll} onContentSizeChange={place} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -GAP }} contentContainerStyle={{ gap: 8, paddingHorizontal: GAP }}>
        {(HOURS.includes(time) ? HOURS : [...HOURS, time].sort()).map((h) => <Chip key={h} label={h} on={time === h} onPress={() => onTime(h)} />)}
      </ScrollView>
      <T s={14} w={500} c={t.sub}>Süre</T>
      <ChipScroll>{(LENGTHS.includes(minutes) ? LENGTHS : [...LENGTHS, minutes].sort((x, y) => x - y)).map((n) => <Chip key={n} label={length(n)} on={minutes === n} onPress={() => onMinutes(n)} />)}</ChipScroll>
    </>
  );
}

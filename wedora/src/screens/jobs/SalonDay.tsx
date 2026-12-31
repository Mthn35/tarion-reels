import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, longDay, minutesOf, range, timeOf, today, weekdayOf, WEEKDAYS_SHORT } from '../../domain/dates';
import { STATUS } from '../../ui/palettes';
import type { DayKey, Job } from '../../domain/types';
import { useNav } from '../../nav';
import { tapFeedback } from '../../platform/haptics';
import { useStore } from '../../store/useStore';
import { ChevronLeft, ChevronRight, Plus } from '../../ui/icons';
import { Button, css, GAP, IconButton, T } from '../../ui/kit';
import { useTheme } from '../../ui/theme';
import { useJobText } from './shared';

const OPEN = 8;
const CLOSE = 22;
const HOUR = 64;
const COLUMN = 104;

/** Aynı kişide üst üste binen randevular yan yana durur. */
function sideBySide(jobs: Job[]): { job: Job; lane: number; lanes: number }[] {
  const out: { job: Job; lane: number; lanes: number }[] = [];
  let group: typeof out = [];
  let end = -1;
  const close = () => { const lanes = Math.max(0, ...group.map((g) => g.lane)) + 1; group.forEach((g) => { g.lanes = lanes; }); group = []; };
  for (const job of [...jobs].sort((a, b) => a.time.localeCompare(b.time))) {
    const start = minutesOf(job.time);
    if (start >= end) close();
    const busy = group.filter((g) => minutesOf(g.job.time) + g.job.minutes > start).map((g) => g.lane);
    let lane = 0;
    while (busy.includes(lane)) lane++;
    const item = { job, lane, lanes: 1 };
    group.push(item);
    out.push(item);
    end = Math.max(end, start + job.minutes);
  }
  close();
  return out;
}

export function SalonDay() {
  const t = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const now = today();
  const { jobs, staff } = useStore();
  const { name } = useJobText();
  const [day, setDay] = useState<DayKey>(now);
  const [width, setWidth] = useState(0);
  const list = jobs.filter((j) => j.panel === 'kuafor' && j.date === day && j.stage !== 'cancelled');
  const loose = list.filter((j) => !staff.some((s) => j.staffIds.includes(s.id)));
  const columns = [...staff.map((s) => ({ id: s.id as string | undefined, name: s.name, items: list.filter((j) => j.staffIds.includes(s.id)) })), ...(loose.length || !staff.length ? [{ id: undefined, name: 'Kişisiz', items: loose }] : [])];
  const column = Math.max(COLUMN, width / columns.length);
  const week = range(addDays(day, -weekdayOf(day)), 7);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 10 }}>
      <View style={[css.page, { gap: 10, paddingBottom: 8 }]}>
        <View style={[css.row, { justifyContent: 'space-between' }]}>
          <T s={28} w={700} accessibilityRole="header">Randevular</T>
          <Button small title="Randevu" icon={Plus} onPress={() => nav.navigate('JobForm', { date: day })} />
        </View>
        <View style={[css.row, { marginHorizontal: -10 }]}>
          <IconButton icon={ChevronLeft} label="Önceki hafta" onPress={() => setDay(addDays(day, -7))} />
          {week.map((d) => {
            const on = d === day;
            const n = jobs.filter((j) => j.panel === 'kuafor' && j.date === d && j.stage !== 'cancelled').length;
            return (
              <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${longDay(d)}, ${n} randevu`} onPress={() => { tapFeedback(); setDay(d); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 12, backgroundColor: on ? t.primary : 'transparent' }}>
                <T s={13} c={on ? t.onPrimary : t.sub} maxFontSizeMultiplier={1.1}>{WEEKDAYS_SHORT[weekdayOf(d)]}</T>
                <T w={d === now || on ? 700 : 500} c={on ? t.onPrimary : d === now ? t.primary : t.ink} maxFontSizeMultiplier={1.1}>{+d.slice(8)}</T>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: n ? (on ? t.onPrimary : t.primary) : 'transparent' }} />
              </Pressable>
            );
          })}
          <IconButton icon={ChevronRight} label="Sonraki hafta" onPress={() => setDay(addDays(day, 7))} />
        </View>
        <T w={600}>{longDay(day)}, {list.length} randevu</T>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} contentOffset={{ x: 0, y: HOUR / 2 }}>
        <View style={[css.page, { flexDirection: 'row' }]}>
          <View style={{ width: 42, paddingTop: 30 }}>
            {Array.from({ length: CLOSE - OPEN }, (_, i) => <T key={i} s={13} c={t.sub} style={{ height: HOUR, fontVariant: ['tabular-nums'], marginTop: i ? 0 : -8, marginBottom: i ? 0 : 8 }} maxFontSizeMultiplier={1}>{timeOf((OPEN + i) * 60)}</T>)}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, marginRight: -GAP }} onLayout={(e) => setWidth(e.nativeEvent.layout.width - GAP)}>
            {columns.map((c) => (
              <View key={c.id ?? 'x'} style={{ width: column, paddingRight: 4 }}>
                <T s={15} w={600} center numberOfLines={1} style={{ height: 30 }}>{c.name}</T>
                <View style={{ height: (CLOSE - OPEN) * HOUR }}>
                  {Array.from({ length: CLOSE - OPEN }, (_, i) => (
                    <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${c.name}, ${timeOf((OPEN + i) * 60)}, randevu aç`} disabled={day < now} onPress={() => nav.navigate('JobForm', { date: day, time: timeOf((OPEN + i) * 60), staffId: c.id })} style={{ height: HOUR, borderTopWidth: 0.5, borderColor: t.line, backgroundColor: i % 2 ? t.surface : 'transparent' }} />
                  ))}
                  {sideBySide(c.items).map(({ job, lane, lanes }) => {
                    const top = Math.max(0, ((minutesOf(job.time) - OPEN * 60) / 60) * HOUR);
                    const height = Math.max(30, (job.minutes / 60) * HOUR - 2);
                    const done = job.stage === 'done';
                    return (
                      <Pressable key={job.id} accessibilityRole="button" accessibilityLabel={`${job.time}, ${name(job)}, ${job.lines.map((l) => l.name).join(', ')}`} onPress={() => nav.navigate('Job', { id: job.id })}
                        style={{ position: 'absolute', top, height, left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%`, paddingRight: 2 }}>
                        <View style={{ flex: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden', backgroundColor: done ? t.soft : job.type === 'Gelin' ? t.primary : STATUS.rented[0] }}>
                          <T s={14} w={600} c={done ? t.sub : job.type === 'Gelin' ? t.onPrimary : '#FFFFFF'} numberOfLines={1} maxFontSizeMultiplier={1.1}>{name(job)}</T>
                          {height > 44 && <T s={13} c={done ? t.sub : job.type === 'Gelin' ? t.onPrimary : '#FFFFFF'} numberOfLines={2} maxFontSizeMultiplier={1.1}>{job.time} {job.lines.map((l) => l.name).join(', ')}</T>}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
}

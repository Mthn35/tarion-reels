import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addMonths, fullDay, longDay, monthGrid, monthLabel, monthOf, shortDay, today, WEEKDAYS_SHORT } from '../../domain/dates';
import { freeSaturdays, jobMoney, slot, type SlotState } from '../../domain/jobs';
import { money, sum } from '../../domain/money';
import { SESSIONS } from '../../domain/panels';
import type { DayKey } from '../../domain/types';
import { useNav } from '../../nav';
import { tapFeedback } from '../../platform/haptics';
import { useStore } from '../../store/useStore';
import { ChevronLeft, ChevronRight, Plus } from '../../ui/icons';
import { Button, Chip, ChipScroll, css, Empty, IconButton, ListRow, Section, T, Tag } from '../../ui/kit';
import { statusColor, useTheme, type Theme } from '../../ui/theme';
import { ResourceList } from './Resources';
import { useJobText } from './shared';

const HALF = ['day', 'evening'] as const;
const slotColor = (t: Theme, s: SlotState) => (s === 'taken' ? statusColor(t, 'rented') : s === 'option' ? statusColor(t, 'care') : t.line);

export function VenueCalendar() {
  const t = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const now = today();
  const { jobs, resources } = useStore();
  const { name } = useJobText();
  const halls = resources.filter((r) => r.panel === 'salon');
  const [month, setMonth] = useState(monthOf(now));
  const [day, setDay] = useState<DayKey>(now);
  const label = (d: DayKey) => halls.flatMap((h) => HALF.map((s) => { const x = slot(h.id, d, s, jobs, now).state; return x === 'free' ? '' : `${h.name} ${SESSIONS[s].toLocaleLowerCase('tr')} ${x === 'taken' ? 'dolu' : 'opsiyonlu'}`; })).filter(Boolean).join(', ') || 'boş';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={[css.page, { paddingTop: insets.top + 10, paddingBottom: 32, gap: 16 }]}>
      <View style={[css.row, { justifyContent: 'space-between' }]}>
        <T s={28} w={700} accessibilityRole="header">Takvim</T>
        <Button small title="Etkinlik" icon={Plus} onPress={() => nav.navigate('JobForm', { date: day < now ? now : day })} />
      </View>
      {!halls.length ? <Empty title="Önce salonlarını ekle" body="Salonun adını ve kapasitesini gir, takvim her salonun gündüz ve akşam seansını ayrı göstersin." action={<Button title="Salon ekle" icon={Plus} onPress={() => nav.navigate('Tabs', { screen: 'Products' })} />} /> : (
        <>
          <View style={{ gap: 6 }}>
            <View style={[css.row, { justifyContent: 'space-between' }]}>
              <IconButton icon={ChevronLeft} label="Önceki ay" onPress={() => setMonth(addMonths(month, -1))} />
              <T w={600} s={18}>{monthLabel(month)}</T>
              <IconButton icon={ChevronRight} label="Sonraki ay" onPress={() => setMonth(addMonths(month, 1))} />
            </View>
            <View style={{ flexDirection: 'row' }}>{WEEKDAYS_SHORT.map((d, i) => <T key={d} s={13} c={i > 4 ? t.primary : t.sub} center style={{ flex: 1 }}>{d}</T>)}</View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {monthGrid(month).map((d) => monthOf(d) !== month ? <View key={d} style={{ width: `${100 / 7}%`, height: 62 }} /> : (
                <Pressable key={d} accessibilityRole="button" accessibilityLabel={`${fullDay(d)}, ${label(d)}`} accessibilityState={{ selected: d === day }} onPress={() => { tapFeedback(); setDay(d); }} style={{ width: `${100 / 7}%`, height: 62, padding: 2 }}>
                  <View style={{ flex: 1, borderRadius: 10, padding: 4, gap: 3, alignItems: 'center', backgroundColor: d === day ? t.primarySoft : 'transparent', borderWidth: d === day ? 1.5 : 0, borderColor: t.primary, opacity: d < now ? 0.55 : 1 }}>
                    <T s={15} w={d === now ? 700 : 500} c={d === now ? t.primary : t.ink} maxFontSizeMultiplier={1.1} style={{ fontVariant: ['tabular-nums'] }}>{+d.slice(8)}</T>
                    {HALF.map((s) => (
                      <View key={s} style={{ flexDirection: 'row', gap: 2, alignSelf: 'stretch' }}>
                        {halls.slice(0, 4).map((h) => <View key={h.id} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: slotColor(t, slot(h.id, d, s, jobs, now).state) }} />)}
                      </View>
                    ))}
                  </View>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingTop: 4 }}>
              <Tag color={slotColor(t, 'taken')} label="Dolu" />
              <Tag color={slotColor(t, 'option')} label="Opsiyonlu" />
              <T s={14} c={t.sub}>Üst sıra gündüz, alt sıra akşam{halls.length > 1 ? `. Soldan sağa: ${halls.slice(0, 4).map((h) => h.name).join(', ')}` : ''}</T>
            </View>
          </View>

          <Section title={longDay(day)} gap={0}>
            {halls.flatMap((h, hi) => HALF.map((s, si) => {
              const x = slot(h.id, day, s, jobs, now);
              const last = hi === halls.length - 1 && si === 1;
              return (
                <ListRow
                  key={h.id + s} last={last}
                  left={<View style={{ width: 6, height: 38, borderRadius: 3, backgroundColor: slotColor(t, x.state) }} />}
                  title={x.job ? name(x.job) : `${h.name}, ${SESSIONS[s].toLocaleLowerCase('tr')}`}
                  sub={x.job ? `${h.name}, ${SESSIONS[x.job.session].toLocaleLowerCase('tr')}, ${x.job.type}, ${x.job.guests} kişi` : `${h.capacity} kişilik`}
                  right={x.job ? <T s={14} w={600} c={t.sub}>{x.state === 'option' ? `Opsiyon ${x.job.optionUntil ? shortDay(x.job.optionUntil) : ''}` : 'Dolu'}</T> : day >= now ? <Button small kind="soft" title="Kayıt aç" onPress={() => nav.navigate('JobForm', { date: day, resourceId: h.id, session: s })} /> : <T s={14} c={t.sub}>Boştu</T>}
                  onPress={x.job && (() => nav.navigate('Job', { id: x.job!.id }))}
                />
              );
            }))}
          </Section>

          <Section title="Boş cumartesi akşamları">
            <ChipScroll>{freeSaturdays(halls, jobs, now).map((x) => <Chip key={x.day} label={`${shortDay(x.day)}, ${x.hall.name}`} onPress={() => { setMonth(monthOf(x.day)); setDay(x.day); }} />)}</ChipScroll>
          </Section>
        </>
      )}
    </ScrollView>
  );
}

export function VenueHalls() {
  const { jobs, entries } = useStore();
  const year = today().slice(0, 4);
  return (
    <ResourceList
      panel="salon" title="Salonlar" addTitle="Salon ekle" capacityLabel="Kapasite (kişi)" emptyTitle="Henüz salon yok"
      emptyBody="Her salonu kapasitesiyle ekle. Aynı salona aynı seansta ikinci düğün yazılamaz."
      sub={(r) => { const own = jobs.filter((j) => j.resourceId === r.id && j.date.startsWith(year) && (j.stage === 'confirmed' || j.stage === 'done')); return `${r.capacity} kişilik\n${year}: ${own.length} etkinlik, ${money(sum(own, (j) => jobMoney(j, entries).total))}`; }}
      inUse={(r) => jobs.some((j) => j.resourceId === r.id)}
    />
  );
}

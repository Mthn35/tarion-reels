import { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { longDay, today } from '../../domain/dates';
import { jobAgenda, jobMoney, type AgendaItem } from '../../domain/jobs';
import { money, sum } from '../../domain/money';
import { JOBS } from '../../domain/panels';
import type { JobPanel } from '../../domain/types';
import { useNav } from '../../nav';
import { tapFeedback } from '../../platform/haptics';
import { useStore } from '../../store/useStore';
import { HeaderArt, LogoMark } from '../../ui/Brand';
import { Check, Plus, SettingsIcon, Tags } from '../../ui/icons';
import { Button, css, Empty, IconButton, ListRow, Section, T } from '../../ui/kit';
import { useTheme } from '../../ui/theme';
import { JobRow, useJobPanel, useJobText } from './shared';

type Agenda = ReturnType<typeof jobAgenda>;
const FIGURES: Record<JobPanel, (a: Agenda) => [string, number][]> = {
  salon: (a) => [['Etkinlik', a.today.length], ['Görev', a.tasks.length], ['Opsiyon', a.options.length], ['Taksit', a.payments.length]],
  foto: (a) => [['Çekim', a.today.length], ['Hazırlık', a.tasks.length], ['Teslim', a.deliveries.length], ['Taksit', a.payments.length]],
  organizasyon: (a) => [['Kurulum', a.today.length], ['Görev', a.tasks.length], ['Bu hafta', a.soon.length], ['Taksit', a.payments.length]],
  kuafor: (a) => [['Randevu', a.today.length], ['Gelin', a.today.filter((x) => x.job.type === 'Gelin').length], ['Bu hafta', a.soon.length], ['Dünden', a.stale.length]],
  balayi: (a) => [['Yolda', a.today.length], ['Gidecek', a.soon.length], ['Teslim', a.deliveries.length], ['Taksit', a.payments.length]],
};
const TODAY_TITLE: Record<JobPanel, string> = { salon: 'Bugünkü etkinlikler', foto: 'Bugünkü çekimler', organizasyon: 'Bugün kurulum', kuafor: 'Sıradaki randevular', balayi: 'Şu an yolda' };

export function JobToday() {
  const t = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const panel = useJobPanel();
  const now = today();
  const { jobs, entries, settings, patch } = useStore();
  const { name } = useJobText();
  const a = useMemo(() => jobAgenda({ jobs, entries }, panel, now, now), [jobs, entries, panel, now]);
  const owed = useMemo(() => sum(jobs.filter((j) => j.panel === panel), (j) => Math.max(0, jobMoney(j, entries).balance)), [jobs, entries, panel]);
  const own = jobs.filter((j) => j.panel === panel);
  const figures = FIGURES[panel](a);
  const quiet = Object.values(a).every((x) => x.length === 0);
  const timed = panel === 'kuafor' || panel === 'foto' || panel === 'organizasyon';

  const list = (title: string, items: AgendaItem[], time = false) => items.length > 0 && (
    <Section title={title} gap={0}>
      {items.map((x, i) => <JobRow key={x.key} job={x.job} time={time} last={i === items.length - 1} sub={x.detail || undefined} right={x.late ? <T s={14} w={600} c={t.danger}>Gecikti</T> : undefined} />)}
    </Section>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={{ backgroundColor: t.field, paddingTop: insets.top + 8, paddingBottom: 22, overflow: 'hidden' }}>
        <HeaderArt panel={panel} color={t.fieldLine} />
        <View style={css.page}>
          <View style={[css.row, { gap: 10, marginRight: -10 }]}>
            <LogoMark color={t.onField} width={28} />
            <T s={15} w={500} c={t.onFieldSub} numberOfLines={1} style={{ flex: 1 }}>{settings.shopName}</T>
            <IconButton icon={Tags} label={JOBS[panel].serviceNoun} color={t.onField} onPress={() => nav.navigate('Services')} />
            <IconButton icon={SettingsIcon} label="Ayarlar" color={t.onField} onPress={() => nav.navigate('Settings')} />
          </View>
          <T s={30} w={700} c={t.onField} accessibilityRole="header" style={{ marginTop: 6 }}>{longDay(now)}</T>
          <View style={{ flexDirection: 'row', marginTop: 20 }}>
            {figures.map(([label, n]) => (
              <View key={label} style={{ flex: 1 }}>
                <T s={34} w={700} c={t.onField} style={{ fontVariant: ['tabular-nums'], opacity: n ? 1 : 0.6 }}>{n}</T>
                <T s={14} w={500} c={t.onFieldSub}>{label}</T>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={[css.page, { gap: 26, paddingTop: 18 }]}>
        <Button title={JOBS[panel].newTitle} icon={Plus} onPress={() => nav.navigate('JobForm')} />
        {own.length === 0
          ? <Empty title={`İlk ${JOBS[panel].noun} kaydını aç`} body="Müşteriyi, günü ve fiyatı gir. Çakışmaları, görevleri ve ödemeleri Wedora takip eder." action={<Button title={`${JOBS[panel].serviceNoun} fiyatlarını gir`} kind="soft" icon={Tags} onPress={() => nav.navigate('Services')} />} />
          : quiet && <Empty title="Bugün iş yok" body="Bugün için kayıt, görev ya da ödeme görünmüyor." />}

        {list('Durumu bekleyenler', a.stale)}
        {list(TODAY_TITLE[panel], a.today, timed)}
        {a.tasks.length > 0 && (
          <Section title="Yapılacaklar" gap={0}>
            {a.tasks.map((x, i) => (
              <ListRow
                key={x.key}
                left={
                  <Pressable
                    accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`${x.detail} yapıldı`} hitSlop={8}
                    onPress={() => { tapFeedback(); patch('jobs', x.job.id, { tasks: x.job.tasks.map((k) => (k.id === x.taskId ? { ...k, done: true } : k)) }); }}
                    style={{ width: 28, height: 28, borderRadius: 9, borderWidth: 2, borderColor: x.late ? t.danger : t.sub, alignItems: 'center', justifyContent: 'center' }}
                  ><Check size={16} color="transparent" /></Pressable>
                }
                title={x.detail}
                sub={name(x.job)}
                right={x.late ? <T s={14} w={600} c={t.danger}>Gecikti</T> : undefined}
                onPress={() => nav.navigate('Job', { id: x.job.id })}
                last={i === a.tasks.length - 1}
              />
            ))}
          </Section>
        )}
        {list('Opsiyonu bitenler', a.options)}
        {list('Teslim edilecekler', a.deliveries)}
        {list('Vadesi gelen ödemeler', a.payments)}
        {list('Önümüzdeki 7 gün', a.soon)}
        {own.length > 0 && <ListRow title="Müşterilerden alacak" right={<T w={600} style={{ fontVariant: ['tabular-nums'] }}>{money(owed)}</T>} onPress={() => nav.navigate('Tabs', { screen: 'Cash' })} last />}
      </View>
    </ScrollView>
  );
}

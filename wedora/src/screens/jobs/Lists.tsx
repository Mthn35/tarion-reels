import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, diffDays, monthLabel, monthOf, shortDay, today } from '../../domain/dates';
import { holdsDate, isClosed, jobMoney, stockLeft } from '../../domain/jobs';
import { money } from '../../domain/money';
import { isTravel, JOBS, stageOf } from '../../domain/panels';
import type { Job } from '../../domain/types';
import { useNav } from '../../nav';
import { useStore } from '../../store/useStore';
import { Plus } from '../../ui/icons';
import { Button, Chip, ChipScroll, css, DayField, Empty, SearchField, Segmented, T } from '../../ui/kit';
import { matches } from '../../ui/records';
import { useTheme } from '../../ui/theme';
import { ResourceList } from './Resources';
import { JobRow, useJobPanel, useJobText } from './shared';

type When = 'open' | 'past' | 'quote';

/** Aya göre gruplanmış iş listesi: çekimler, organizasyonlar, satışlar. */
function JobList({ title, extra, filter, tail }: { title: string; extra?: React.ReactNode; filter?: (j: Job) => boolean; tail?: (j: Job) => string | undefined }) {
  const t = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const panel = useJobPanel();
  const jobs = useStore((s) => s.jobs);
  const { name, place } = useJobText();
  const [when, setWhen] = useState<When>('open');
  const [query, setQuery] = useState('');
  const rows = jobs
    .filter((j) => j.panel === panel && (!filter || filter(j)) && (when === 'quote' ? j.stage === 'quote' : when === 'past' ? isClosed(j) : !isClosed(j) && j.stage !== 'quote') && matches(query, name(j), place(j), j.no))
    .sort((a, b) => (when === 'past' ? -1 : 1) * (a.date + a.time).localeCompare(b.date + b.time));
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 10 }}>
      <View style={[css.page, { gap: 12, paddingBottom: 8 }]}>
        <View style={[css.row, { justifyContent: 'space-between' }]}>
          <T s={28} w={700} accessibilityRole="header">{title}</T>
          <Button small title="Ekle" icon={Plus} onPress={() => nav.navigate('JobForm')} />
        </View>
        {extra}
        <SearchField label="Müşteri, yer ya da numara ara" value={query} onChange={setQuery} />
        <Segmented value={when} onChange={setWhen} options={[['open', 'Açık'], ['quote', 'Teklif'], ['past', 'Kapanan']]} />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(j) => j.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[css.page, { paddingBottom: 32 }]}
        renderItem={({ item, index }) => (
          <>
            {(index === 0 || monthOf(rows[index - 1]!.date) !== monthOf(item.date)) && <T s={18} w={600} style={{ paddingTop: 14 }}>{monthLabel(monthOf(item.date))}</T>}
            <JobRow job={item} sub={tail?.(item)} last={index === rows.length - 1 || monthOf(rows[index + 1]!.date) !== monthOf(item.date)} />
          </>
        )}
        ListEmptyComponent={<Empty title="Kayıt yok" body={query ? 'Başka bir ad ya da numara dene.' : `Bu listede gösterilecek ${JOBS[panel].noun} bulunmuyor.`} />}
      />
    </View>
  );
}

export const PhotoShoots = () => <JobList title="Çekimler" />;

export function OrgEvents() {
  const entries = useStore((s) => s.entries);
  return <JobList title="Organizasyonlar" tail={(j) => (j.stage === 'quote' || !j.lines.length ? undefined : `${j.tasks.filter((k) => k.done).length}/${j.tasks.length} görev, kâr ${money(jobMoney(j, entries).profit)}`)} />;
}

export function HoneymoonSales() {
  const [kind, setKind] = useState<'all' | 'trip' | 'order'>('all');
  return (
    <JobList
      title="Satışlar"
      filter={(j) => kind === 'all' || isTravel(j) === (kind === 'trip')}
      extra={<ChipScroll>{([['all', 'Hepsi'], ['trip', 'Balayı turları'], ['order', 'Siparişler']] as const).map(([k, l]) => <Chip key={k} label={l} on={kind === k} onPress={() => setKind(k)} />)}</ChipScroll>}
      tail={(j) => (isTravel(j) ? undefined : j.lines.map((l) => `${l.qty > 1 ? `${l.qty} ` : ''}${l.name}`).join(', '))}
    />
  );
}

/** Çekim bittikten sonraki yol: seçim, kurgu, teslim. */
export function PhotoDeliveries() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNav();
  const now = today();
  const { jobs, patch, entries } = useStore();
  const stages = JOBS.foto.stages.filter((s) => ['selection', 'edit', 'ready'].includes(s.key));
  const all = jobs.filter((j) => j.panel === 'foto' && stages.some((s) => s.key === j.stage)).sort((a, b) => (a.deliverDue ?? '9').localeCompare(b.deliverDue ?? '9'));
  const [stage, setStage] = useState<string | null>(null);
  const rows = all.filter((j) => !stage || j.stage === stage);
  const due = (j: Job) => {
    if (!j.deliverDue) return undefined;
    const n = diffDays(now, j.deliverDue);
    return n < 0 ? `Teslim ${-n} gün gecikti` : n === 0 ? 'Teslim bugün' : `Teslim ${shortDay(j.deliverDue)}, ${n} gün kaldı`;
  };
  const advance = (j: Job) => {
    const next = stageOf(j).next[0]!;
    // Son adımda kalan ödeme sorulmalı; o yüzden kaydın kendi sayfası açılır.
    if (next.to === 'done' && jobMoney(j, entries).balance > 0) nav.navigate('Job', { id: j.id });
    else patch('jobs', j.id, { stage: next.to });
  };
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 10 }}>
      <View style={[css.page, { gap: 12, paddingBottom: 8 }]}>
        <T s={28} w={700} accessibilityRole="header">Teslimler</T>
        <ChipScroll>
          <Chip label={`Hepsi ${all.length}`} on={!stage} onPress={() => setStage(null)} />
          {stages.map((s) => <Chip key={s.key} label={`${s.label} ${all.filter((j) => j.stage === s.key).length}`} on={stage === s.key} onPress={() => setStage(s.key)} />)}
        </ChipScroll>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(j) => j.id}
        contentContainerStyle={[css.page, { paddingBottom: 32 }]}
        renderItem={({ item: j, index }) => (
          <View style={{ paddingBottom: 12 }}>
            <JobRow job={j} sub={due(j)} last />
            <Button small kind="soft" title={stageOf(j).next[0]!.label} style={{ alignSelf: 'flex-start', marginLeft: 60 }} onPress={() => advance(j)} />
            {index < rows.length - 1 && <View style={{ height: 0.5, backgroundColor: t.line, marginTop: 12 }} />}
          </View>
        )}
        ListEmptyComponent={<Empty title="Bekleyen teslim yok" body="Çekildi diye işaretlediğin işler seçim, kurgu ve teslim sırasıyla burada görünür." />}
      />
    </View>
  );
}

export function OrgStock() {
  const t = useTheme();
  const now = today();
  const jobs = useStore((s) => s.jobs);
  const [day, setDay] = useState(addDays(now, 0));
  const live = jobs.filter((j) => j.panel === 'organizasyon' && holdsDate(j, now));
  return (
    <ResourceList
      panel="organizasyon" title="Depo" addTitle="Malzeme ekle" capacityLabel="Elinde kaç adet var" emptyTitle="Depo boş"
      emptyBody="Sandalye, şamdan, çiçek arkı gibi malzemeleri adediyle ekle. Aynı güne fazlası yazılamaz."
      header={<DayField label="Hangi gün için bakıyorsun" value={day} onChange={setDay} />}
      sub={(r) => { const using = live.filter((j) => j.date <= day && day <= j.endDate && j.equipment.some((e) => e.resourceId === r.id)).length; return `Toplam ${r.capacity}${using ? `, ${using} işte kullanılıyor` : ''}`; }}
      right={(r) => { const left = stockLeft(r, day, day, live); return <View style={{ alignItems: 'flex-end' }}><T s={19} w={700} c={left > 0 ? t.ink : t.danger} style={{ fontVariant: ['tabular-nums'] }}>{left}</T><T s={13} c={t.sub}>boşta</T></View>; }}
      inUse={(r) => jobs.some((j) => j.equipment.some((e) => e.resourceId === r.id))}
    />
  );
}

import type { ReactNode } from 'react';
import { View } from 'react-native';
import { MONTHS_SHORT, shortDay } from '../../domain/dates';
import { isTravel, SESSIONS, stageOf } from '../../domain/panels';
import type { Job, JobPanel } from '../../domain/types';
import { useNav } from '../../nav';
import { useStore } from '../../store/useStore';
import { ListRow, T, Tag } from '../../ui/kit';
import { useLookups } from '../../ui/records';
import { toneColor, useTheme } from '../../ui/theme';

/** Bu ekranlar yalnızca iş panellerinde açılır. */
export const useJobPanel = () => useStore((s) => s.settings.panel) as JobPanel;

export function useJobText() {
  const { customers } = useLookups();
  const resources = useStore((s) => s.resources);
  const name = (j: Job) => j.fields.couple || customers.get(j.customerId)?.name || 'Silinmiş müşteri';
  const hall = (j: Job) => resources.find((r) => r.id === j.resourceId)?.name;
  const place = (j: Job, short = false) =>
    [
      j.type,
      j.panel === 'salon' && [hall(j), SESSIONS[j.session].toLocaleLowerCase('tr')].filter(Boolean).join(' '),
      j.panel === 'kuafor' && j.lines.map((l) => l.name).join(', '),
      j.panel !== 'salon' && j.fields.place,
      isTravel(j) && !short && `${shortDay(j.date)} – ${shortDay(j.endDate)}`,
      !!j.guests && `${j.guests} kişi`,
    ].filter(Boolean).join(', ');
  return { name, hall, place };
}

export function DateBlock({ job, time }: { job: Job; time?: boolean }) {
  const t = useTheme();
  const [top, bottom] = time ? [job.time, `${job.minutes} dk`] : [String(+job.date.slice(8)), MONTHS_SHORT[+job.date.slice(5, 7) - 1]!];
  return (
    <View style={{ width: time ? 58 : 48, alignItems: time ? 'flex-start' : 'center', borderRadius: 12, paddingVertical: 6, backgroundColor: time ? 'transparent' : t.surface }}>
      <T s={time ? 17 : 20} w={700} c={t.primary} style={{ fontVariant: ['tabular-nums'], lineHeight: 24 }}>{top}</T>
      <T s={13} c={t.sub}>{bottom}</T>
    </View>
  );
}

export function StageTag({ job }: { job: Job }) {
  const t = useTheme();
  const s = stageOf(job);
  return <Tag color={toneColor(t, s.tone)} label={s.label} />;
}

export function JobRow({ job, sub, right, last, time }: { job: Job; sub?: string; right?: ReactNode; last?: boolean; time?: boolean }) {
  const nav = useNav();
  const { name, place } = useJobText();
  return (
    <ListRow
      left={<DateBlock job={job} time={time} />}
      title={name(job)}
      sub={[place(job, !!sub), sub].filter(Boolean).join('\n')}
      right={right ?? <StageTag job={job} />}
      onPress={() => nav.navigate('Job', { id: job.id })}
      last={last}
    />
  );
}

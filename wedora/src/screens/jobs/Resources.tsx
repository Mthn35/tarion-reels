import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Resource } from '../../domain/types';
import { newId, useStore } from '../../store/useStore';
import { confirm } from '../../ui/feedback';
import { ChevronRight, Plus, Trash } from '../../ui/icons';
import { Button, css, Empty, Field, ListRow, Sheet, T } from '../../ui/kit';
import { useTheme } from '../../ui/theme';

export function ResourceList({ panel, title, addTitle, capacityLabel, emptyTitle, emptyBody, sub, right, inUse, header }: {
  panel: Resource['panel']; title: string; addTitle: string; capacityLabel: string; emptyTitle: string; emptyBody: string;
  sub: (r: Resource) => string; right?: (r: Resource) => ReactNode; inUse: (r: Resource) => boolean; header?: ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { resources, put, remove } = useStore();
  const [edit, setEdit] = useState<Resource | null>(null);
  const rows = resources.filter((r) => r.panel === panel);
  const add = () => setEdit({ id: newId(), panel, name: '', capacity: 0, note: '' });
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={[css.page, { paddingTop: insets.top + 10, paddingBottom: 32, gap: 12 }]}>
      <View style={[css.row, { justifyContent: 'space-between' }]}>
        <T s={28} w={700} accessibilityRole="header">{title}</T>
        <Button small title="Ekle" icon={Plus} onPress={add} />
      </View>
      {rows.length > 0 && header}
      {rows.length ? <View>{rows.map((r, i) => <ListRow key={r.id} title={r.name} sub={sub(r)} right={right?.(r) ?? <ChevronRight size={18} color={t.sub} />} onPress={() => setEdit(r)} last={i === rows.length - 1} />)}</View>
        : <Empty title={emptyTitle} body={emptyBody} action={<Button title={addTitle} icon={Plus} onPress={add} />} />}
      <Sheet open={!!edit} title={edit && resources.some((r) => r.id === edit.id) ? 'Düzenle' : addTitle} onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Field label="Ad" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} />
            <Field label={capacityLabel} value={edit.capacity ? String(edit.capacity) : ''} keyboardType="number-pad" onChangeText={(v) => setEdit({ ...edit, capacity: Math.min(99999, +v.replace(/\D/g, '') || 0) })} />
            <Field label="Not" value={edit.note} onChangeText={(note) => setEdit({ ...edit, note })} />
            <Button title="Kaydet" disabled={!edit.name.trim() || !edit.capacity} onPress={() => { put('resources', { ...edit, name: edit.name.trim() }); setEdit(null); }} />
            {resources.some((r) => r.id === edit.id) && (inUse(edit)
              ? <T s={14} c={t.sub}>Kayıtlarda kullanıldığı için silinemez.</T>
              : <Button title="Sil" kind="danger" icon={Trash} onPress={() => { const r = edit; setEdit(null); setTimeout(() => confirm({ title: `${r.name} silinsin mi?`, action: 'Sil', danger: true, onYes: () => remove('resources', r.id) }), 400); }} />)}
          </>
        )}
      </Sheet>
    </ScrollView>
  );
}

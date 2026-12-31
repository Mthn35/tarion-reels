import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { money } from '../../domain/money';
import { JOBS } from '../../domain/panels';
import type { Kurus, Service } from '../../domain/types';
import { newId, useStore } from '../../store/useStore';
import { confirm } from '../../ui/feedback';
import { ChevronRight, Plus, Trash } from '../../ui/icons';
import { Button, css, Empty, Field, ListRow, MoneyField, Sheet, Stepper, T } from '../../ui/kit';
import { ToggleRow } from '../../ui/records';
import { useTheme } from '../../ui/theme';
import { useJobPanel } from './shared';

/** Fiyat listesi; bazı panellerde sekme, bazılarında ayrı sayfa olarak açılır. */
export function ServicesScreen({ tab }: { tab?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const panel = useJobPanel();
  const cfg = JOBS[panel];
  const { services, put, remove } = useStore();
  const [edit, setEdit] = useState<Service | null>(null);
  const rows = services.filter((s) => s.panel === panel).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const add = () => setEdit({ id: newId(), panel, name: '', price: 0, cost: 0, minutes: cfg.time ? 60 : 0, perGuest: false });
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: tab ? insets.top + 10 : 0 }}>
      {tab && (
        <View style={[css.page, css.row, { justifyContent: 'space-between', paddingBottom: 8 }]}>
          <T s={28} w={700} accessibilityRole="header">{panel === 'kuafor' ? 'Hizmetler' : 'Fiyatlar'}</T>
          <Button small title="Ekle" icon={Plus} onPress={add} />
        </View>
      )}
      <FlatList
        data={rows}
        keyExtractor={(s) => s.id}
        contentContainerStyle={[css.page, { paddingBottom: 40 }]}
        renderItem={({ item: s, index }) => (
          <ListRow
            title={s.name}
            sub={[s.minutes ? `${s.minutes} dk` : '', s.perGuest ? 'kişi başı' : '', cfg.cost && s.cost ? `maliyet ${money(s.cost)}` : ''].filter(Boolean).join(', ')}
            right={<View style={[css.row, { gap: 6 }]}><T w={600} c={s.price ? t.ink : t.primary}>{s.price ? money(s.price) : 'Fiyat gir'}</T><ChevronRight size={18} color={t.sub} /></View>}
            onPress={() => setEdit(s)}
            last={index === rows.length - 1}
          />
        )}
        ListEmptyComponent={<Empty title="Fiyat listesi boş" body="Sık sattıklarını ekle, kayıt açarken tek dokunuşla gelsin." />}
        ListFooterComponent={!tab ? <Button title="Ekle" kind="soft" icon={Plus} style={{ marginTop: 16 }} onPress={add} /> : undefined}
      />
      {edit && <ServiceSheet
        key={edit.id} service={edit} isNew={!services.some((s) => s.id === edit.id)} onClose={() => setEdit(null)}
        onSave={(s) => { put('services', s); setEdit(null); }}
        // Açılır sayfa kapanmadan ikinci pencere açmak iOS'ta ikisini de kilitler.
        onDelete={() => { const s = edit; setEdit(null); setTimeout(() => confirm({ title: `${s.name} silinsin mi?`, body: 'Eski kayıtlardaki fiyatlar değişmez.', action: 'Sil', danger: true, onYes: () => remove('services', s.id) }), 400); }}
      />}
    </View>
  );
}
export const ServicesTab = () => <ServicesScreen tab />;
export const ServicesPage = () => <ServicesScreen />;

function ServiceSheet({ service, isNew, onSave, onDelete, onClose }: { service: Service; isNew: boolean; onSave: (s: Service) => void; onDelete: () => void; onClose: () => void }) {
  const cfg = JOBS[service.panel];
  const [s, setS] = useState(service);
  const [price, setPrice] = useState<Kurus | null>(service.price);
  const [cost, setCost] = useState<Kurus | null>(service.cost);
  return (
    <Sheet open title={isNew ? 'Listeye ekle' : 'Düzenle'} onClose={onClose}>
      <Field label="Ad" value={s.name} onChangeText={(name) => setS({ ...s, name })} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <MoneyField label="Satış fiyatı" value={price} onChange={setPrice} style={{ flex: 1 }} />
        {cfg.cost && <MoneyField label="Maliyet" value={cost} onChange={setCost} style={{ flex: 1 }} />}
      </View>
      {cfg.time && <Stepper label="Süre" suffix=" dk" max={990} value={s.minutes} onChange={(n) => setS({ ...s, minutes: n > s.minutes ? s.minutes + 15 : Math.max(0, s.minutes - 15) })} />}
      {cfg.guests && <ToggleRow title="Kişi başı fiyat" value={s.perGuest} onChange={(perGuest) => setS({ ...s, perGuest })} />}
      <Button title="Kaydet" disabled={!s.name.trim() || price === null || cost === null} onPress={() => onSave({ ...s, name: s.name.trim(), price: price!, cost: cost! })} />
      {!isNew && <Button title="Sil" kind="danger" icon={Trash} onPress={onDelete} />}
    </Sheet>
  );
}

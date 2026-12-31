import { useState } from 'react';
import { View } from 'react-native';
import { today } from '../domain/dates';
import { useCloud } from '../cloud/cloud';
import { exportBackup, parseBackup } from '../domain/backup';
import { JOBS, PANEL } from '../domain/panels';
import { EMPTY_DATA, type Kurus, type Settings, type Staff } from '../domain/types';
import { useNav } from '../nav';
import { deleteAllPhotos, pickText, shareText } from '../platform/files';
import { askReminderPermission, remindersSupported } from '../platform/reminders';
import { dataOf, newId, useStore } from '../store/useStore';
import { attempt, confirm, toast } from '../ui/feedback';
import { ChevronRight, Plus, Trash } from '../ui/icons';
import { Button, Empty, Field, ListRow, MoneyField, Notice, Page, Section, Sheet, Stepper, T } from '../ui/kit';
import { ToggleRow } from '../ui/records';
import { useTheme } from '../ui/theme';
import { PanelIcon } from '../ui/Brand';
import { AccountSection, LeaveSection } from './Account';
import { PanelGrid } from './Welcome';

export function SettingsScreen() {
  const t = useTheme();
  const nav = useNav();
  const store = useStore();
  const { settings, setSettings, staff } = store;
  const [fee, setFee] = useState<Kurus | null>(settings.lateFeePerDay);
  const panel = settings.panel ?? 'gelinlik';
  const member = useCloud((s) => s.status === 'in') && !settings.demo;
  const staffOnly = useCloud((s) => s.me?.role === 'staff') && member;
  const text = (key: 'shopName' | 'ownerName' | 'phone' | 'email' | 'city' | 'address' | 'terms') => ({ value: settings[key], onChangeText: (v: string) => setSettings({ [key]: v } as Partial<Settings>) });

  const restore = () => attempt(async () => {
    const raw = await pickText();
    if (raw === null) return;
    const data = parseBackup(raw);
    if (!data) return 'Bu dosya bir Wedora yedeği değil ya da bozuk.';
    confirm({
      title: 'Yedek yüklensin mi?',
      body: `Yedekte ${data.customers.length} müşteri, ${data.rentals.length + data.jobs.length} işlem var. ${member ? 'İşletmedeki herkesin kayıtlarının' : 'Telefondaki kayıtların'} yerine geçer.`,
      action: 'Yükle', danger: true,
      onYes: () => { store.replaceAll({ ...data, settings: { ...data.settings, onboarded: true, demo: false } }); toast('Yedek yüklendi'); },
    });
  }, 'Dosya okunamadı');

  return (
    <Page>
      {settings.demo && (
        <Notice tone="warn">
          <T w={600} c={t.warnInk}>Örnek kayıtlarla geziyorsun.</T>
          <Button small title="Kendi panelimi aç" style={{ alignSelf: 'flex-start' }} onPress={() => confirm({ title: 'Kendi panelini açalım', body: 'Örnek kayıtlar silinir, kayıt ekranına dönersin.', action: 'Devam et', onYes: () => store.replaceAll(EMPTY_DATA) })} />
        </Notice>
      )}
      {member && <AccountSection />}
      <Section title="Panelim" gap={0}>
        <ListRow left={<PanelIcon panel={panel} color={t.primary} />} title={PANEL[panel].name} sub={PANEL[panel].about} right={<T w={600} c={t.primary}>Değiştir</T>} onPress={() => nav.navigate('PanelPick')} />
        {panel !== 'gelinlik' && <ListRow title={JOBS[panel].serviceNoun} sub="Fiyat listesi" right={<ChevronRight size={20} color={t.sub} />} onPress={() => nav.navigate('Services')} last />}
      </Section>
      <Section title="İşletme" gap={14}>
        <Field label="İşletme adı" {...text('shopName')} />
        <Field label="Yetkili" {...text('ownerName')} />
        <Field label="Telefon" {...text('phone')} keyboardType="phone-pad" />
        <Field label="E-posta" {...text('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
        <Field label="Şehir" {...text('city')} />
        <Field label="Adres" {...text('address')} />
      </Section>
      {panel === 'gelinlik' && <Section title="Takvim payları" gap={4}>
        <Stepper label="Teslimden önce hazırlık" suffix=" gün" max={30} value={settings.prepDays} onChange={(prepDays) => setSettings({ prepDays })} />
        <Stepper label="İadeden sonra bakım" suffix=" gün" max={30} value={settings.careDays} onChange={(careDays) => setSettings({ careDays })} />
        <Stepper label="Kargo yolu" suffix=" gün" max={15} value={settings.cargoDays} onChange={(cargoDays) => setSettings({ cargoDays })} />
      </Section>}
      <Section title="Sözleşme" gap={14}>
        {panel === 'gelinlik' && <MoneyField label="Günlük gecikme bedeli" value={fee} onChange={(v) => { setFee(v); if (v !== null) setSettings({ lateFeePerDay: v }); }} />}
        <Field label="Koşullar (her satır bir madde)" {...text('terms')} multiline />
      </Section>
      <Section title="Çalışma" gap={0}>
        <ListRow title="Personel" sub={staff.length ? staff.map((s) => s.name).join(', ') : 'Kuaför, terzi ya da satış ekle'} right={<ChevronRight size={20} color={t.sub} />} onPress={() => nav.navigate('Staff')} last />
        <ToggleRow
          title="Sabah özeti"
          sub={remindersSupported ? "Her gün 09.00'da o günün işleri bildirim olarak gelir" : 'Telefondaki uygulamada çalışır'}
          value={settings.reminders}
          onChange={(on) => {
            if (!on) return setSettings({ reminders: false });
            void attempt(async () => {
              if (!(await askReminderPermission())) return remindersSupported ? 'Bildirim izni kapalı. Telefon ayarlarından açabilirsin.' : 'Bildirimler telefondaki uygulamada çalışır.';
              setSettings({ reminders: true });
            }, 'Bildirim açılamadı');
          }}
        />
      </Section>
      <Section title="Yedek" gap={10}>
        <T c={t.sub}>{member ? 'Kayıtların hesabında saklanır. İstersen ayrıca dosya olarak da alabilirsin. Ürün fotoğrafları yalnızca çekildiği telefonda durur.' : 'Kayıtlar yalnızca bu cihazda durur. Telefon kaybolursa geri gelmesi için düzenli yedek al. Ürün fotoğrafları yedeğe girmez.'}</T>
        <Button title="Yedek al" kind="soft" onPress={() => void attempt(() => shareText(exportBackup(dataOf(store)), `wedora-yedek-${today()}.json`, 'application/json'), 'Yedek alınamadı')} />
        {!staffOnly && <Button title="Yedekten yükle" kind="soft" onPress={() => void restore()} />}
        {!member && <Button title="Bütün kayıtları sil" kind="danger" onPress={() => confirm({ title: 'Bütün kayıtlar silinsin mi?', body: 'Müşteriler, işler, ürünler, fotoğraflar ve kasa silinir. Bu işlem geri alınamaz.', action: 'Hepsini sil', danger: true, onYes: () => { nav.popToTop(); store.replaceAll(EMPTY_DATA); deleteAllPhotos(); } })} />}
      </Section>
      {member && <LeaveSection />}
    </Page>
  );
}

export function PanelPickScreen() {
  const nav = useNav();
  const t = useTheme();
  const { settings, choosePanel } = useStore();
  return (
    <Page>
      <T c={t.sub}>Panel değişince ana sayfa, takvim ve fiyat listesi o işe göre açılır. Eski panelindeki kayıtlar silinmez; geri dönünce yerinde bulursun. Müşteriler ve kasa ortaktır.</T>
      <PanelGrid value={settings.panel} onPick={(p) => { choosePanel(p); nav.popToTop(); toast(`${PANEL[p].name} paneli açıldı`); }} />
    </Page>
  );
}

export function StaffScreen() {
  const { staff, appointments, jobs, put, remove } = useStore();
  const [edit, setEdit] = useState<Staff | null>(null);
  const isNew = !!edit && !staff.some((s) => s.id === edit.id);
  const change = (c: Partial<Staff>) => setEdit((e) => e && { ...e, ...c });
  const t = useTheme();
  return (
    <Page footer={<Button title="Personel ekle" icon={Plus} onPress={() => setEdit({ id: newId(), name: '', role: '', commission: 0 })} />}>
      {staff.length ? (
        <View>{staff.map((s, i) => <ListRow key={s.id} title={s.name} sub={[s.role, s.commission ? `%${s.commission} prim` : ''].filter(Boolean).join(', ')} right={<ChevronRight size={20} color={t.sub} />} onPress={() => setEdit(s)} last={i === staff.length - 1} />)}</View>
      ) : <Empty title="Personel yok" body="Personel ekleyince randevular kişiye bağlanır, aynı saate iki iş yazılırsa uyarı gelir." />}
      <Sheet open={!!edit} title={isNew ? 'Yeni personel' : 'Personel'} onClose={() => setEdit(null)}>
        {edit && (
          <>
            <Field label="Ad" value={edit.name} onChangeText={(name) => change({ name })} />
            <Field label="Görev" value={edit.role} onChangeText={(role) => change({ role })} placeholder="Kuaför" />
            <Stepper label="Yaptığı işten prim" suffix=" %" max={100} value={edit.commission} onChange={(commission) => change({ commission })} />
            <Button title="Kaydet" disabled={!edit.name.trim()} onPress={() => { put('staff', { ...edit, name: edit.name.trim(), role: edit.role.trim() }); setEdit(null); }} />
            {!isNew && <Button title="Sil" kind="danger" icon={Trash} onPress={() => {
              const s = edit;
              setEdit(null);
              // Açılır sayfa kapanmadan ikinci pencere açmak iOS'ta ikisini de kilitler.
              setTimeout(() => confirm({ title: `${s.name} silinsin mi?`, body: appointments.some((a) => a.staffId === s.id) || jobs.some((j) => j.staffIds.includes(s.id)) ? 'İşleri kalır ama personelsiz görünür.' : undefined, action: 'Sil', danger: true, onYes: () => remove('staff', s.id) }), 400);
            }} />}
          </>
        )}
      </Sheet>
    </Page>
  );
}

import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { whatsappNumber } from '../domain/messages';
import { PANEL } from '../domain/panels';
import { PANELS, type PanelKey } from '../domain/types';
import { tapFeedback } from '../platform/haptics';
import { useStore } from '../store/useStore';
import { HeaderArt, LogoMark, LogoWord, PanelIcon } from '../ui/Brand';
import { ChevronLeft } from '../ui/icons';
import { Button, css, Field, IconButton, T } from '../ui/kit';
import { useTheme } from '../ui/theme';

export function PanelGrid({ value, onPick }: { value?: PanelKey | null; onPick: (p: PanelKey) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {PANELS.map((p) => {
        const on = p === value;
        return (
          <Pressable
            key={p}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${PANEL[p].name}. ${PANEL[p].about}`}
            onPress={() => { tapFeedback(); onPick(p); }}
            style={({ pressed }) => ({ flexBasis: '46%', flexGrow: 1, minHeight: 128, borderRadius: 18, padding: 14, gap: 4, backgroundColor: on ? t.primarySoft : t.surface, borderWidth: 2, borderColor: on ? t.primary : 'transparent', opacity: pressed ? 0.7 : 1 })}
          >
            <PanelIcon panel={p} color={t.primary} />
            <T w={600} style={{ marginTop: 4 }}>{PANEL[p].name}</T>
            <T s={14} c={t.sub}>{PANEL[p].about}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function WelcomeScreen() {
  const [panel, setPanel] = useState<PanelKey | null>(null);
  return panel ? <SignUp panel={panel} onBack={() => setPanel(null)} /> : <Choose onPick={setPanel} />;
}

function Choose({ onPick }: { onPick: (p: PanelKey) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={[css.page, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 24, gap: 18 }]}>
      <View style={{ alignItems: 'center', gap: 11 }}>
        <LogoMark color={t.primary} width={92} />
        <LogoWord color={t.primary} width={168} />
      </View>
      <View style={{ gap: 4 }}>
        <T s={26} w={700} center accessibilityRole="header">İşini seç, panelin açılsın</T>
        <T c={t.sub} center>Her işin ekranı ayrı. Sonradan değiştirebilirsin.</T>
      </View>
      <PanelGrid onPick={onPick} />
    </ScrollView>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function SignUp({ panel, onBack }: { panel: PanelKey; onBack: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { setSettings, choosePanel, loadDemo } = useStore();
  const [f, setF] = useState({ ownerName: '', shopName: '', phone: '', email: '', city: '' });
  const [tried, setTried] = useState(false);
  const field = (key: keyof typeof f) => ({ value: f[key], onChangeText: (v: string) => setF((x) => ({ ...x, [key]: v })) });
  const errors = {
    ownerName: f.ownerName.trim() ? null : 'Adını yaz',
    shopName: f.shopName.trim() ? null : 'İşletmenin adını yaz',
    phone: whatsappNumber(f.phone) ? null : 'Numarayı 05xx ile yaz',
    email: EMAIL.test(f.email.trim()) ? null : 'E-posta adresini kontrol et',
  };
  const save = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    choosePanel(panel);
    setSettings({ ownerName: f.ownerName.trim(), shopName: f.shopName.trim(), phone: f.phone.trim(), email: f.email.trim(), city: f.city.trim(), onboarded: true });
  };
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}>
        <View style={{ backgroundColor: t.field, paddingTop: insets.top + 8, paddingBottom: 26, overflow: 'hidden' }}>
          <HeaderArt panel={panel} color={t.fieldLine} />
          <View style={[css.page, { gap: 10 }]}>
            <View style={{ marginLeft: -12 }}><IconButton icon={ChevronLeft} label="Panel seçimine dön" color={t.onField} size={26} onPress={onBack} /></View>
            <PanelIcon panel={panel} color={t.onField} size={38} />
            <T s={28} w={700} c={t.onField} accessibilityRole="header">{PANEL[panel].name}</T>
            <T c={t.onFieldSub}>{PANEL[panel].about}</T>
          </View>
        </View>
        <View style={[css.page, { gap: 14, paddingTop: 22 }]}>
          <Field label="Ad soyad" {...field('ownerName')} autoComplete="name" textContentType="name" error={tried ? errors.ownerName : null} />
          <Field label="İşletme adı" {...field('shopName')} autoComplete="organization" error={tried ? errors.shopName : null} />
          <Field label="Telefon" {...field('phone')} keyboardType="phone-pad" autoComplete="tel" placeholder="05xx xxx xx xx" error={tried ? errors.phone : null} />
          <Field label="E-posta" {...field('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" error={tried ? errors.email : null} />
          <Field label="Şehir" {...field('city')} />
          <Button title="Panelimi aç" onPress={save} style={{ marginTop: 6 }} />
          <Button title="Önce örnek kayıtlarla gez" kind="soft" onPress={() => loadDemo(panel)} />
          <T s={14} c={t.sub} center>Bilgilerin yalnızca bu telefonda saklanır.</T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

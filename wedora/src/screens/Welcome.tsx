import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cloudEnabled } from '../cloud/config';
import { signUp } from '../cloud/cloud';
import { whatsappNumber } from '../domain/messages';
import { PANEL } from '../domain/panels';
import { PANELS, type PanelKey } from '../domain/types';
import { tapFeedback } from '../platform/haptics';
import { useStore } from '../store/useStore';
import { HeaderArt, LogoMark, LogoWord, PanelIcon } from '../ui/Brand';
import { ChevronLeft } from '../ui/icons';
import { Button, css, Field, IconButton, Notice, T } from '../ui/kit';
import { useTheme } from '../ui/theme';
import { ForgotScreen, LoginScreen, PasswordField, useBusy, VerifyScreen } from './Account';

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

type Step = { at: 'choose' } | { at: 'form'; panel: PanelKey | null } | { at: 'login' } | { at: 'code' | 'forgot'; email: string };

export function WelcomeScreen() {
  const [step, setStep] = useState<Step>({ at: 'choose' });
  const home = () => setStep({ at: 'choose' });
  const code = (email: string) => setStep({ at: 'code', email });
  if (step.at === 'form') return <SignUp panel={step.panel} onBack={home} onCode={code} />;
  if (step.at === 'login') return <LoginScreen onBack={home} onCode={code} onForgot={(email) => setStep({ at: 'forgot', email })} />;
  if (step.at === 'code') return <VerifyScreen email={step.email} onBack={home} />;
  if (step.at === 'forgot') return <ForgotScreen initial={step.email} onBack={() => setStep({ at: 'login' })} />;
  return <Choose onPick={(panel) => setStep({ at: 'form', panel })} onLogin={() => setStep({ at: 'login' })} onInvite={() => setStep({ at: 'form', panel: null })} />;
}

function Choose({ onPick, onLogin, onInvite }: { onPick: (p: PanelKey) => void; onLogin: () => void; onInvite: () => void }) {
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
      {cloudEnabled && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Giriş yap" kind="soft" style={{ flex: 1 }} onPress={onLogin} />
          <Button title="Davet kodum var" kind="soft" style={{ flex: 1 }} onPress={onInvite} />
        </View>
      )}
      <PanelGrid onPick={onPick} />
    </ScrollView>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** panel null ise kişi davet koduyla var olan işletmeye katılıyordur. */
function SignUp({ panel, onBack, onCode }: { panel: PanelKey | null; onBack: () => void; onCode: (email: string) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { setSettings, choosePanel, loadDemo } = useStore();
  const [f, setF] = useState({ ownerName: '', shopName: '', phone: '', email: '', city: '', password: '', invite: '' });
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useBusy();
  const field = (key: keyof typeof f) => ({ value: f[key], onChangeText: (v: string) => setF((x) => ({ ...x, [key]: v })) });
  const errors = {
    ownerName: f.ownerName.trim() ? null : 'Adını yaz',
    shopName: !panel || f.shopName.trim() ? null : 'İşletmenin adını yaz',
    phone: !panel || whatsappNumber(f.phone) ? null : 'Numarayı 05xx ile yaz',
    email: EMAIL.test(f.email.trim()) ? null : 'E-posta adresini kontrol et',
    password: !cloudEnabled || (f.password.length >= 8 && /\d/.test(f.password) && /\p{L}/u.test(f.password)) ? null : 'En az 8 karakter, harf ve rakam olsun',
    invite: panel || f.invite.trim() ? null : 'İşletme sahibinin verdiği kodu yaz',
  };
  const save = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    const name = f.ownerName.trim();
    if (cloudEnabled)
      return run(async () => {
        const profile = panel ? { name, panel, shopName: f.shopName.trim(), phone: f.phone.trim(), city: f.city.trim() } : { name, invite: f.invite.trim() };
        if ((await signUp(f.email, f.password, profile)) === 'code') onCode(f.email.trim());
      });
    choosePanel(panel!);
    setSettings({ ownerName: name, shopName: f.shopName.trim(), phone: f.phone.trim(), email: f.email.trim(), city: f.city.trim(), onboarded: true });
  };
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}>
        <View style={{ backgroundColor: t.field, paddingTop: insets.top + 8, paddingBottom: 26, overflow: 'hidden' }}>
          {panel && <HeaderArt panel={panel} color={t.fieldLine} />}
          <View style={[css.page, { gap: 10 }]}>
            <View style={{ marginLeft: -12 }}><IconButton icon={ChevronLeft} label="Panel seçimine dön" color={t.onField} size={26} onPress={onBack} /></View>
            {panel ? <PanelIcon panel={panel} color={t.onField} size={38} /> : <LogoMark color={t.onField} width={48} />}
            <T s={28} w={700} c={t.onField} accessibilityRole="header">{panel ? PANEL[panel].name : 'İşletmeye katıl'}</T>
            <T c={t.onFieldSub}>{panel ? PANEL[panel].about : 'İşletme sahibinin verdiği davet koduyla ortak deftere gir.'}</T>
          </View>
        </View>
        <View style={[css.page, { gap: 14, paddingTop: 22 }]}>
          {error && <Notice tone="danger"><T w={600} c={t.danger}>{error}</T></Notice>}
          {!panel && <Field label="Davet kodu" {...field('invite')} autoCapitalize="characters" autoCorrect={false} error={tried ? errors.invite : null} />}
          <Field label="Ad soyad" {...field('ownerName')} autoComplete="name" textContentType="name" error={tried ? errors.ownerName : null} />
          {panel && <Field label="İşletme adı" {...field('shopName')} autoComplete="organization" error={tried ? errors.shopName : null} />}
          {panel && <Field label="Telefon" {...field('phone')} keyboardType="phone-pad" autoComplete="tel" placeholder="05xx xxx xx xx" error={tried ? errors.phone : null} />}
          <Field label="E-posta" {...field('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" error={tried ? errors.email : null} />
          {cloudEnabled && <PasswordField isNew value={f.password} onChange={(password) => setF((x) => ({ ...x, password }))} error={tried ? errors.password : null} />}
          {panel && <Field label="Şehir" {...field('city')} />}
          <Button title={busy ? 'Açılıyor' : cloudEnabled ? 'Üye ol' : 'Panelimi aç'} disabled={busy} onPress={save} style={{ marginTop: 6 }} />
          {panel && <Button title="Önce örnek kayıtlarla gez" kind="soft" disabled={busy} onPress={() => loadDemo(panel)} />}
          <T s={14} c={t.sub} center>{cloudEnabled ? 'Kayıtların hesabında saklanır, başka işletmeler göremez.' : 'Bilgilerin yalnızca bu telefonda saklanır.'}</T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

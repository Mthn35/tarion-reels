import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { askReset, confirmEmail, deleteAccount, hasUnsentWork, invite, joinShop, removeMember, resendCode, resetPassword, signIn, signOut, syncNow, useCloud, type Member } from '../cloud/cloud';
import { LogoMark } from '../ui/Brand';
import { confirm, toast } from '../ui/feedback';
import { ChevronLeft, Plus } from '../ui/icons';
import { Button, css, Field, IconButton, ListRow, Notice, Section, Sheet, T } from '../ui/kit';
import { useTheme } from '../ui/theme';

/** Sunucu işlemi sürerken düğmeyi kilitler, hatayı formda gösterir. */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    void work().catch((e: unknown) => setError(e instanceof Error ? e.message : 'Bir sorun çıktı.')).finally(() => setBusy(false));
  };
  return { busy, error, run, setError };
}

export function AuthPage({ title, sub, onBack, error, children }: { title: string; sub?: string; onBack?: () => void; error?: string | null; children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[css.page, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 28, gap: 16 }]}>
        <View style={{ height: 44, marginLeft: -12 }}>{onBack && <IconButton icon={ChevronLeft} label="Geri" size={26} onPress={onBack} />}</View>
        <LogoMark color={t.primary} width={72} />
        <View style={{ gap: 4 }}>
          <T s={28} w={700} accessibilityRole="header">{title}</T>
          {sub && <T c={t.sub}>{sub}</T>}
        </View>
        {error && <Notice tone="danger"><T w={600} c={t.danger}>{error}</T></Notice>}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export const PasswordField = ({ label = 'Şifre', value, onChange, isNew, error }: { label?: string; value: string; onChange: (v: string) => void; isNew?: boolean; error?: string | null }) => (
  <Field label={label} value={value} onChangeText={onChange} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete={isNew ? 'new-password' : 'current-password'} textContentType={isNew ? 'newPassword' : 'password'} error={error} />
);
const EmailField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <Field label="E-posta" value={value} onChangeText={onChange} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" />
);
const CodeField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <Field label="E-postana gelen kod" value={value} onChangeText={(v) => onChange(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={10} autoComplete="one-time-code" textContentType="oneTimeCode" />
);

export function LoginScreen({ onBack, onCode, onForgot }: { onBack: () => void; onCode: (email: string) => void; onForgot: (email: string) => void }) {
  const [email, setEmail] = useState(useCloud.getState().email);
  const [password, setPassword] = useState('');
  const { busy, error, run } = useBusy();
  const go = () => {
    const work = () => run(async () => { if ((await signIn(email, password)) === 'code') onCode(email); });
    if (hasUnsentWork() && email.trim().toLowerCase() !== useCloud.getState().email)
      confirm({ title: 'Başka hesapla girilsin mi?', body: 'Bu telefonda önceki hesabın sunucuya gönderilmemiş değişiklikleri var. Başka hesapla girersen silinir.', action: 'Yine de gir', danger: true, onYes: work });
    else work();
  };
  return (
    <AuthPage title="Giriş yap" onBack={onBack} error={error}>
      <EmailField value={email} onChange={setEmail} />
      <PasswordField value={password} onChange={setPassword} />
      <Button title={busy ? 'Giriliyor' : 'Giriş yap'} disabled={busy || !email.trim() || !password} onPress={go} />
      <Button title="Şifremi unuttum" kind="plain" onPress={() => onForgot(email)} />
    </AuthPage>
  );
}

export function VerifyScreen({ email, onBack }: { email: string; onBack: () => void }) {
  const [code, setCode] = useState('');
  const { busy, error, run } = useBusy();
  return (
    <AuthPage title="E-postanı onayla" sub={`${email} adresine bir kod gönderdik. Gelmediyse gereksiz klasörüne bak.`} onBack={onBack} error={error}>
      <CodeField value={code} onChange={setCode} />
      <Button title={busy ? 'Onaylanıyor' : 'Onayla'} disabled={busy || code.length < 6} onPress={() => run(() => confirmEmail(email, code))} />
      <Button title="Kodu yeniden gönder" kind="plain" disabled={busy} onPress={() => run(async () => { await resendCode(email); toast('Kod yeniden gönderildi'); })} />
    </AuthPage>
  );
}

export function ForgotScreen({ initial, onBack }: { initial: string; onBack: () => void }) {
  const [email, setEmail] = useState(initial);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useBusy();
  return (
    <AuthPage title="Şifreni yenile" sub={sent ? `${email} kayıtlıysa bir kod gönderdik. Kodu ve yeni şifreni yaz.` : 'E-postana bir kod gönderelim.'} onBack={onBack} error={error}>
      {!sent ? (
        <>
          <EmailField value={email} onChange={setEmail} />
          <Button title={busy ? 'Gönderiliyor' : 'Kod gönder'} disabled={busy || !email.trim()} onPress={() => run(async () => { await askReset(email); setSent(true); })} />
        </>
      ) : (
        <>
          <CodeField value={code} onChange={setCode} />
          <PasswordField label="Yeni şifre (en az 8 karakter)" isNew value={password} onChange={setPassword} />
          <Button title={busy ? 'Kaydediliyor' : 'Şifreyi değiştir ve gir'} disabled={busy || code.length < 6 || password.length < 8} onPress={() => run(() => resetPassword(email, code, password))} />
        </>
      )}
    </AuthPage>
  );
}

/** Hesap var ama işletme yok: davet kodu tutmadı ya da kişi işletmeden çıkarıldı. */
export function NoShopScreen() {
  const email = useCloud((s) => s.email);
  const [code, setCode] = useState('');
  const { busy, error, run } = useBusy();
  return (
    <AuthPage title="Bir işletmeye bağlı değilsin" sub={`${email} ile girdin. İşletme sahibinden yeni davet kodu iste.`} error={error}>
      <Field label="Davet kodu" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} />
      <Button title={busy ? 'Bağlanıyor' : 'İşletmeye katıl'} disabled={busy || !code.trim()} onPress={() => run(() => joinShop(code))} />
      <Button title="Çıkış yap" kind="soft" disabled={busy} onPress={() => run(() => signOut(true))} />
    </AuthPage>
  );
}

const clock = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`; };
export function useSyncText(): string {
  const { syncing, failed, pending, lastSync } = useCloud();
  if (failed) return pending ? `Bağlantı yok, ${pending} değişiklik bekliyor` : 'Sunucuya ulaşılamadı';
  if (syncing) return 'Eşitleniyor';
  if (pending) return `${pending} değişiklik gönderilecek`;
  return lastSync ? `Güncel, ${clock(lastSync)}` : 'Güncel';
}

export function AccountSection() {
  const t = useTheme();
  const { email, me, syncing } = useCloud();
  const text = useSyncText();
  const [code, setCode] = useState<string | null>(null);
  const { busy, error, run } = useBusy();
  const owner = me?.role === 'owner';
  const message = `Wedora uygulamasında ${me?.shopName ?? 'işletmemize'} davetlisin. Uygulamayı aç, "Davet kodum var"a dokun ve şu kodu yaz: ${code}. Kod 7 gün geçerli ve tek kullanımlık.`;
  return (
    <>
      <Section title="Hesabım" gap={0}>
        <ListRow title={email} sub={owner ? 'İşletme sahibi' : 'Personel'} />
        <ListRow title="Eşitleme" sub={text} right={<Button small kind="soft" title="Eşitle" disabled={syncing} onPress={() => void syncNow()} />} last />
      </Section>
      <Section title="Uygulamayı kullananlar" gap={0}>
        {me?.members.map((m: Member, i) => (
          <ListRow key={m.id} title={m.name || 'Adsız'} sub={m.role === 'owner' ? 'İşletme sahibi' : 'Personel'} last={i === me.members.length - 1}
            right={owner && m.role === 'staff' ? <Button small kind="danger" title="Çıkar" onPress={() => confirm({ title: `${m.name || 'Bu kişi'} çıkarılsın mı?`, body: 'Bir sonraki bağlantısında defter telefonundan silinir. Girdiği kayıtlar sende kalır.', action: 'Çıkar', danger: true, onYes: () => run(() => removeMember(m.id)) })} /> : undefined} />
        ))}
        {owner && <Button title="Personel davet et" kind="soft" icon={Plus} disabled={busy} style={{ marginTop: 10 }} onPress={() => run(async () => setCode(await invite()))} />}
        {error && <T c={t.danger} style={{ marginTop: 10 }}>{error}</T>}
      </Section>
      <Sheet open={!!code} title="Davet kodu" onClose={() => setCode(null)}>
        <T s={32} w={700} center selectable style={{ letterSpacing: 2 }}>{code && `${code.slice(0, 5)}-${code.slice(5)}`}</T>
        <T c={t.sub} center>Tek kişi kullanabilir, 7 gün geçerli. Katılan kişi bütün kayıtları ve kasayı görür.</T>
        {Platform.OS !== 'web' && <Button title="Daveti gönder" onPress={() => void Share.share({ message })} />}
      </Sheet>
    </>
  );
}

export function LeaveSection() {
  const me = useCloud((s) => s.me);
  const { busy, error, run } = useBusy();
  const t = useTheme();
  const owner = me?.role === 'owner';
  return (
    <Section gap={10}>
      <Button title="Çıkış yap" kind="soft" disabled={busy} onPress={() => run(() => signOut())} />
      <Button title="Hesabımı sil" kind="danger" disabled={busy} onPress={() => confirm({
        title: 'Hesabın silinsin mi?',
        body: owner ? 'İşletmenin bütün kayıtları sunucudan ve herkesin telefonundan silinir. Bu işlem geri alınamaz. Önce yedek almanı öneririz.' : 'Hesabın silinir, işletmenin kayıtları işletmede kalır. Bu işlem geri alınamaz.',
        action: 'Hesabı sil', danger: true, onYes: () => run(deleteAccount),
      })} />
      {error && <T c={t.danger}>{error}</T>}
    </Section>
  );
}

/** Ana sayfa başlığında yalnızca bir sorun varken görünür. */
export function SyncNote({ color }: { color: string }) {
  const { status, failed, pending } = useCloud();
  const text = useSyncText();
  if (status !== 'in' || !failed || !pending) return null;
  return <T s={14} w={500} c={color}>{text}</T>;
}

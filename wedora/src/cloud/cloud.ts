import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';
import { EMPTY_DATA, type PanelKey } from '../domain/types';
import { storage } from '../platform/storage';
import { dataOf, useStore } from '../store/useStore';
import { cloudEnabled, SUPABASE_KEY, SUPABASE_URL } from './config';
import { sessionStorage } from './session';
import { allKeys, changedKeys, syncOnce, type SyncState } from './sync';

export interface Member { id: string; name: string; role: 'owner' | 'staff' }
export interface Me { shopId: string; shopName: string; role: 'owner' | 'staff'; userId: string; members: Member[] }
/** Kayıt sırasında girilenler hesaba yazılır; e-posta başka zaman onaylansa da işletme bu bilgilerle açılır. */
export interface Profile { name: string; shopName?: string; phone?: string; city?: string; panel?: PanelKey; invite?: string }

interface Cloud {
  /** off: üyelik kapalı, out: giriş yok, noshop: hesap var ama işletme yok. */
  status: 'off' | 'loading' | 'out' | 'noshop' | 'in';
  email: string;
  me: Me | null;
  syncing: boolean;
  lastSync: number | null;
  failed: boolean;
  pending: number;
}
export const useCloud = create<Cloud>(() => ({ status: cloudEnabled ? 'loading' : 'off', email: '', me: null, syncing: false, lastSync: null, failed: false, pending: 0 }));

export class CloudError extends Error {}
const MESSAGES: [RegExp, string][] = [
  [/invalid.*credentials/i, 'E-posta ya da şifre yanlış.'],
  [/already.*registered|user_already_exists/i, 'Bu e-posta kayıtlı. Giriş yapmayı dene.'],
  [/not.*confirmed/i, 'E-posta henüz onaylanmadı.'],
  [/expired|invalid.*(token|otp)/i, 'Kod yanlış ya da süresi dolmuş.'],
  [/weak|password.*(least|short|characters)/i, 'Daha güçlü bir şifre seç: en az 8 karakter, harf ve rakam.'],
  [/same_password|different from the old/i, 'Yeni şifre eskisinden farklı olmalı.'],
  [/rate limit|too many|security purposes/i, 'Çok fazla deneme oldu. Birkaç dakika sonra yeniden dene.'],
  [/bad_code/, 'Davet kodu yanlış ya da süresi dolmuş.'],
  [/already_member/, 'Bu hesap zaten bir işletmeye bağlı.'],
  [/fetch|network|timeout/i, 'Sunucuya ulaşılamadı. İnternetini kontrol et.'],
];
const explain = (e: unknown): CloudError => {
  const x = e as { message?: string; code?: string; name?: string };
  const text = `${x?.code ?? ''} ${x?.name ?? ''} ${x?.message ?? e}`;
  return new CloudError(MESSAGES.find(([r]) => r.test(text))?.[1] ?? 'Bir sorun çıktı. Biraz sonra yeniden dene.');
};

let client: SupabaseClient | null = null;
const api = (): SupabaseClient => (client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage: sessionStorage, storageKey: 'wedora-session', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
}));
async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await api().rpc(name, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}

const KEY = 'wedora-sync';
let state: SyncState | null = null;
const save = (s: SyncState | null) => {
  state = s;
  if (s) storage.setItem(KEY, JSON.stringify(s));
  else storage.removeItem(KEY);
  useCloud.setState({ pending: s ? Object.keys(s.outbox).length : 0 });
};

let applying = false;
const quietly = (run: () => void) => {
  applying = true;
  try { run(); } finally { applying = false; }
};

let running: Promise<void> | null = null;
/** Aynı anda tek eşitleme çalışır; sürerken çağıran onu bekler. */
export function syncNow(): Promise<void> {
  if (!state || useCloud.getState().status !== 'in') return Promise.resolve();
  const owner = state.userId;
  running ??= (async () => {
    useCloud.setState({ syncing: true });
    try {
      await syncOnce({
        data: () => dataOf(useStore.getState()),
        apply: (d) => quietly(() => useStore.getState().replaceAll(d)),
        // Eşitleme sürerken çıkış yapıldıysa kalan adımlar başkasının defterine yazmamalı.
        state: () => { if (state?.userId !== owner) throw new Error('signed_out'); return state; },
        save,
        rpc,
      });
      useCloud.setState({ failed: false, lastSync: Date.now() });
    } catch (e) {
      if (/not_a_member/.test(String(e))) await refreshMe().catch(() => {});
      if (state) useCloud.setState({ failed: true });
    } finally {
      running = null;
      useCloud.setState({ syncing: false });
    }
  })();
  return running;
}

async function refreshMe(): Promise<void> {
  const me = await rpc<Me | null>('wedora_me');
  if (me) {
    if (state) save({ ...state, me });
    return useCloud.setState({ me });
  }
  // İşletmeden çıkarıldı: kayıtlar bu telefonda kalmamalı.
  wipe();
  useCloud.setState({ status: 'noshop', me: null });
}
const wipe = () => {
  save(null);
  quietly(() => useStore.getState().replaceAll(EMPTY_DATA));
};

function fillProfile(p: Profile): void {
  const store = useStore.getState();
  if (p.panel) store.choosePanel(p.panel);
  store.setSettings({ ownerName: p.name, shopName: p.shopName ?? '', phone: p.phone ?? '', city: p.city ?? '', email: useCloud.getState().email });
}

/** Hesabı bu telefona bağlar: yeni işletmede ilk ayarları gönderir, var olanda bütün defteri indirir. */
async function attach(me: Me, profile: Profile | null): Promise<void> {
  // Aynı hesap yeniden girdiyse defter ve gönderilmemiş değişiklikler yerinde durur.
  if (state?.userId === me.userId && useStore.getState().settings.onboarded) {
    save({ ...state, me });
    useCloud.setState({ me, status: 'in' });
    return void syncNow();
  }
  quietly(() => useStore.getState().replaceAll(EMPTY_DATA));
  save({ userId: me.userId, cursor: 0, outbox: {}, email: useCloud.getState().email, me });
  const first = await rpc<unknown[]>('wedora_pull', { p_since: 0, p_limit: 1 });
  if (!first.length && profile) {
    quietly(() => fillProfile(profile));
    const at = new Date().toISOString();
    save({ ...state!, outbox: Object.fromEntries(allKeys(dataOf(useStore.getState())).map((k) => [k, { at, deleted: false }])) });
  }
  useCloud.setState({ me, status: 'in' });
  await syncNow();
  if (useCloud.getState().failed) {
    useCloud.setState({ status: 'out' });
    throw new Error('network');
  }
  quietly(() => useStore.getState().setSettings({ onboarded: true }));
}

async function connect(): Promise<void> {
  const { data } = await api().auth.getSession();
  const user = data.session?.user;
  if (!user) return useCloud.setState({ status: 'out', email: '', me: null });
  useCloud.setState({ email: user.email ?? '' });
  const profile = (user.user_metadata ?? {}) as Partial<Profile>;
  let me = await rpc<Me | null>('wedora_me');
  if (!me && profile.invite) {
    try {
      me = await rpc<Me>('wedora_join', { p_code: profile.invite, p_person: profile.name ?? '' });
    } catch (e) {
      if (!/bad_code/.test(String(e))) throw e;
      return useCloud.setState({ status: 'noshop' });
    }
  }
  if (!me && profile.shopName) me = await rpc<Me>('wedora_create_shop', { p_shop: profile.shopName, p_person: profile.name ?? '' });
  if (!me) return useCloud.setState({ status: 'noshop' });
  await attach(me, me.role === 'owner' && profile.shopName ? { ...profile, name: profile.name ?? '' } : null);
}

/** Uygulama açılışında bir kez çağrılır; kayıt deposu okunduktan sonra. Durdurma işlevi döner. */
export function startCloud(): () => void {
  if (!cloudEnabled) return () => {};
  const auth = api().auth;
  void (async () => {
    const raw = await storage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as SyncState) : null;
    if (saved && useStore.getState().settings.onboarded) {
      // İnternet yokken de defter hemen açılır; oturum arkada denetlenir.
      save(saved);
      useCloud.setState({ status: 'in', email: saved.email ?? '', me: (saved.me as Me | undefined) ?? null });
      const { data, error } = await auth.getSession();
      if (!data.session) {
        if (!error) useCloud.setState({ status: 'out' });
        else useCloud.setState({ failed: true });
        return;
      }
      await refreshMe().catch(() => {});
      return syncNow();
    }
    await connect();
  })().catch(() => {
    if (useCloud.getState().status === 'loading') useCloud.setState({ status: 'out' });
  });

  const { data: listener } = auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') useCloud.setState({ status: 'out', me: null });
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stopStore = useStore.subscribe((now, before) => {
    if (applying || !state || useCloud.getState().status !== 'in') return;
    const changes = changedKeys(before, now);
    if (!changes.length) return;
    const at = new Date().toISOString();
    save({ ...state, outbox: { ...state.outbox, ...Object.fromEntries(changes.map((c) => [c.key, { at, deleted: c.deleted }])) } });
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 1500);
  });
  const poll = setInterval(() => { if (AppState.currentState === 'active') void syncNow(); }, 30_000);
  const stopApp = AppState.addEventListener('change', (s) => {
    if (Platform.OS !== 'web') void (s === 'active' ? auth.startAutoRefresh() : auth.stopAutoRefresh());
    if (s === 'active') void syncNow();
  });
  return () => { clearTimeout(timer); clearInterval(poll); stopStore(); stopApp.remove(); listener.subscription.unsubscribe(); };
}

async function guarded<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    throw e instanceof CloudError ? e : explain(e);
  }
}
const check = <T extends { error: unknown }>(r: T): T => {
  if (r.error) throw r.error;
  return r;
};
const mail = (s: string) => s.trim().toLowerCase();

/** 'code': e-postaya gelen kod bekleniyor. */
export const signUp = (email: string, password: string, profile: Profile): Promise<'in' | 'code'> => guarded(async () => {
  const { data } = check(await api().auth.signUp({ email: mail(email), password, options: { data: profile } }));
  // Onay açıkken Supabase kayıtlı e-postayı hata yerine boş kimlikle bildirir.
  if (data.user && data.user.identities?.length === 0) throw new CloudError('Bu e-posta kayıtlı. Giriş yapmayı dene.');
  if (!data.session) return 'code';
  await connect();
  return 'in';
});
export const signIn = (email: string, password: string): Promise<'in' | 'code'> => guarded(async () => {
  const { error } = await api().auth.signInWithPassword({ email: mail(email), password });
  if (error?.code === 'email_not_confirmed') return 'code';
  if (error) throw error;
  await connect();
  return 'in';
});
/** Bekleyen değişikliği olan başka bir hesap var mı; giriş onun gönderilmemiş kayıtlarını siler. */
export const hasUnsentWork = () => !!state && Object.keys(state.outbox).length > 0;

export const confirmEmail = (email: string, token: string) => guarded(async () => {
  check(await api().auth.verifyOtp({ email: mail(email), token: token.trim(), type: 'signup' }));
  await connect();
});
export const resendCode = (email: string) => guarded(async () => { check(await api().auth.resend({ type: 'signup', email: mail(email) })); });
export const askReset = (email: string) => guarded(async () => { check(await api().auth.resetPasswordForEmail(mail(email))); });
export const resetPassword = (email: string, token: string, password: string) => guarded(async () => {
  check(await api().auth.verifyOtp({ email: mail(email), token: token.trim(), type: 'recovery' }));
  check(await api().auth.updateUser({ password }));
  await connect();
});
export const joinShop = (code: string) => guarded(async () => {
  const { data } = await api().auth.getUser();
  const me = await rpc<Me>('wedora_join', { p_code: code, p_person: (data.user?.user_metadata as Partial<Profile>)?.name ?? '' });
  await attach(me, null);
});
export const invite = () => guarded(() => rpc<string>('wedora_invite'));
export const removeMember = (id: string) => guarded(async () => useCloud.setState({ me: await rpc<Me>('wedora_remove_member', { p_user: id }) }));

/** Gönderilmemiş değişiklik varsa önce onları yollar; yollayamazsa çıkmaz. */
export const signOut = (force = false) => guarded(async () => {
  await syncNow();
  if (!force && hasUnsentWork()) throw new CloudError('Gönderilmemiş değişikliklerin var. İnternete bağlanıp yeniden dene.');
  wipe();
  await api().auth.signOut({ scope: 'local' });
  useCloud.setState({ status: 'out', me: null, email: '', lastSync: null, failed: false });
});
export const deleteAccount = () => guarded(async () => {
  await rpc('wedora_delete_account');
  wipe();
  await api().auth.signOut({ scope: 'local' });
  useCloud.setState({ status: 'out', me: null, email: '', lastSync: null, failed: false });
});

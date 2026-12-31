/**
 * Supabase proje adresi ve herkese açık (publishable) anahtarı. Bu anahtar uygulamanın içinde gider, gizli değildir;
 * koruma veritabanındaki kurallardadır. "secret" ya da "service_role" anahtarını buraya asla yazma.
 * İkisi boşken uygulama üyeliksiz, yalnızca telefonda çalışır.
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
export const cloudEnabled = SUPABASE_URL !== '' && SUPABASE_KEY !== '';

import * as SecureStore from 'expo-secure-store';

/** Oturum anahtarı telefonun güvenli kasasında durur. Kasa tek kayda 2 KB alır; oturum daha uzun olduğu için parçalanır. */
const SIZE = 1800;
const part = (key: string, i: number) => `${key}.${i}`;
const safe = (key: string) => key.replace(/[^\w.-]/g, '_');

async function clear(key: string): Promise<void> {
  const count = +((await SecureStore.getItemAsync(key)) ?? 0);
  await SecureStore.deleteItemAsync(key);
  for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(part(key, i));
}
export const sessionStorage = {
  async getItem(name: string): Promise<string | null> {
    const key = safe(name);
    const count = +((await SecureStore.getItemAsync(key)) ?? 0);
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(part(key, i))));
    return parts.includes(null) ? null : parts.join('');
  },
  async setItem(name: string, value: string): Promise<void> {
    const key = safe(name);
    await clear(key);
    const count = Math.ceil(value.length / SIZE);
    for (let i = 0; i < count; i++) await SecureStore.setItemAsync(part(key, i), value.slice(i * SIZE, (i + 1) * SIZE));
    // Sayı en son yazılır; yarıda kalan yazma eksik oturum gibi okunmaz.
    await SecureStore.setItemAsync(key, String(count));
  },
  removeItem: (name: string) => clear(safe(name)),
};

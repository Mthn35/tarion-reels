/** Tarayıcı depolamayı kapatmış olabilir (gizli sekme, gömülü sayfa); o zaman kayıtlar yalnızca bellekte durur. */
const memory = new Map<string, string>();
export const setWriteErrorHandler = (_: () => void) => {};
export const storage = {
  getItem(name: string): string | null {
    try { return window.localStorage.getItem(name); } catch { return memory.get(name) ?? null; }
  },
  setItem(name: string, value: string): void {
    try { window.localStorage.setItem(name, value); } catch { memory.set(name, value); }
  },
  removeItem(name: string): void {
    try { window.localStorage.removeItem(name); } catch { memory.delete(name); }
  },
};

import { beforeEach, expect, it, vi } from 'vitest';

const disk = new Map<string, string>();
let failWrites = false;
vi.mock('expo-file-system', () => {
  class File {
    constructor(_dir: string, private name: string) {}
    get exists() { return disk.has(this.name); }
    async text() { return disk.get(this.name)!; }
    async write(t: string) { await Promise.resolve(); if (failWrites) throw new Error('disk full'); disk.set(this.name, t); }
    async copy(to: File) { disk.set(to.name, disk.get(this.name)!); }
    async move(to: File) { disk.set(to.name, disk.get(this.name)!); disk.delete(this.name); }
    delete() { disk.delete(this.name); }
  }
  return { File, Paths: { document: 'doc' } };
});
const { storage, setWriteErrorHandler } = await import('../src/platform/storage');
const settle = () => new Promise((r) => setTimeout(r, 20));
beforeEach(() => { disk.clear(); failWrites = false; });

it('hızlı art arda kayıtta son hali yazar, öncekini yedekte tutar', async () => {
  storage.setItem('d', '{"n":1}');
  await settle();
  for (let n = 2; n <= 5; n++) storage.setItem('d', `{"n":${n}}`);
  await settle();
  expect(await storage.getItem('d')).toBe('{"n":5}');
  expect(JSON.parse(disk.get('d.bak')!).n).toBeLessThan(5);
  expect(disk.has('d.tmp')).toBe(false);
});
it('yarım kalmış dosyada yedekten açar', async () => {
  disk.set('d.json', '{"n":');
  disk.set('d.bak', '{"n":1}');
  expect(await storage.getItem('d')).toBe('{"n":1}');
});
it('iki dosya da bozuksa boş defter açmaz', async () => {
  disk.set('d.json', '{"n":');
  await expect(storage.getItem('d')).rejects.toThrow();
  expect(await storage.getItem('yok')).toBeNull();
});
it('yer kalmazsa haber verir, eski kaydı bozmaz ve sonra yeniden yazabilir', async () => {
  const failed = vi.fn();
  setWriteErrorHandler(failed);
  disk.set('d.json', '{"n":1}');
  failWrites = true;
  storage.setItem('d', '{"n":2}');
  await settle();
  expect(failed).toHaveBeenCalledOnce();
  expect(await storage.getItem('d')).toBe('{"n":1}');
  failWrites = false;
  storage.setItem('d', '{"n":3}');
  await settle();
  expect(await storage.getItem('d')).toBe('{"n":3}');
});

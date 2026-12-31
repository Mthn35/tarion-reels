import { File, Paths } from 'expo-file-system';

/**
 * Kayıtlar tek JSON dosyasında durur. AsyncStorage kullanılmaz: Android'de 2 MB'ı geçen kayıt okunamaz,
 * bu da birkaç yıllık defterin açılmaması demektir.
 */
const file = (name: string) => new File(Paths.document, name);
const readable = async (f: File): Promise<string | null> => {
  if (!f.exists) return null;
  try {
    const text = await f.text();
    JSON.parse(text);
    return text;
  } catch {
    return null;
  }
};

let onWriteError: (() => void) | undefined;
export const setWriteErrorHandler = (f: () => void) => { onWriteError = f; };

const waiting = new Map<string, string>();
let running = false;
/** Yazma sıraya girer ve yalnızca son hal yazılır. Uygulama yazarken kapanırsa eski dosya ya da yedeği sağlam kalır. */
async function flush(): Promise<void> {
  if (running) return;
  running = true;
  try {
    for (let next = waiting.entries().next(); !next.done; next = waiting.entries().next()) {
      const [name, text] = next.value;
      waiting.delete(name);
      const temp = file(`${name}.tmp`);
      await temp.write(text);
      const main = file(`${name}.json`);
      if (main.exists) await main.copy(file(`${name}.bak`), { overwrite: true });
      await temp.move(file(`${name}.json`), { overwrite: true });
    }
  } catch {
    onWriteError?.();
  } finally {
    running = false;
  }
}

export const storage = {
  async getItem(name: string): Promise<string | null> {
    const main = file(`${name}.json`);
    const backup = file(`${name}.bak`);
    // Geçici dosya ancak son yazma yarıda kaldıysa vardır; tamsa yedekten yenidir.
    const text = (await readable(main)) ?? (await readable(file(`${name}.tmp`))) ?? (await readable(backup));
    // Dosya var ama okunamıyorsa boş defterle başlamak kayıtların üzerine yazardı.
    if (text === null && (main.exists || backup.exists)) throw new Error('unreadable');
    return text;
  },
  setItem(name: string, value: string): void {
    waiting.set(name, value);
    void flush();
  },
  removeItem(name: string): void {
    for (const f of [file(`${name}.json`), file(`${name}.bak`)]) if (f.exists) f.delete();
  },
};

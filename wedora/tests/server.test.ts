import { beforeAll, describe, expect, it } from 'vitest';
import { startServer } from './server';

type Server = Awaited<ReturnType<typeof startServer>>;
interface Me { shopId: string; role: string; members: { id: string; name: string; role: string }[] }
let s: Server;
let owner: string, staff: string, rival: string;
const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString();
const change = (id: string, data: unknown, n = 0, more = {}) => ({ list: 'customers', id, data, at: at(n), ...more });

beforeAll(async () => {
  s = await startServer();
  [owner, staff, rival] = [await s.addUser('sahip@example.com'), await s.addUser('personel@example.com'), await s.addUser('rakip@example.com')];
});

describe('üyelik sunucusu', () => {
  it('giriş yapmayan hiçbir işlevi çağıramaz', async () => {
    for (const [f, a] of [['wedora_me', {}], ['wedora_pull', { p_since: 0 }], ['wedora_push', { p_changes: [] }], ['wedora_create_shop', { p_shop: 'x', p_person: '' }], ['wedora_join', { p_code: 'x', p_person: '' }], ['wedora_delete_account', {}]] as const)
      await expect(s.rpc(null, f, a), f).rejects.toThrow(/permission denied/);
  });
  it('üye tablolara doğrudan ulaşamaz', async () => {
    for (const sql of ['select * from wedora.records', 'select * from wedora.invites', "select wedora.current_member()"])
      await expect(s.db.transaction(async (tx) => { await tx.exec('set local role authenticated'); await tx.query(sql); })).rejects.toThrow(/permission denied/);
  });
  it('işletme açar, yeniden denemede ikincisini açmaz', async () => {
    expect(await s.rpc(owner, 'wedora_me')).toBeNull();
    const a = await s.rpc<Me>(owner, 'wedora_create_shop', { p_shop: 'Butik', p_person: 'Sahip' });
    const b = await s.rpc<Me>(owner, 'wedora_create_shop', { p_shop: 'Başka', p_person: 'Sahip' });
    expect(a).toMatchObject({ role: 'owner', shopName: 'Butik' });
    expect(b.shopId).toBe(a.shopId);
    await s.rpc(rival, 'wedora_create_shop', { p_shop: 'Rakip', p_person: '' });
  });
  it('işletmesi olmayan kayıt okuyup yazamaz', async () => {
    await expect(s.rpc(staff, 'wedora_pull', { p_since: 0 })).rejects.toThrow('not_a_member');
    await expect(s.rpc(staff, 'wedora_push', { p_changes: [] })).rejects.toThrow('not_a_member');
  });
  it('davet kodu bir kez çalışır, süresi dolunca çalışmaz', async () => {
    await expect(s.rpc(staff, 'wedora_join', { p_code: 'YANLIS', p_person: '' })).rejects.toThrow('bad_code');
    const code = await s.rpc<string>(owner, 'wedora_invite');
    await s.db.exec("update wedora.invites set expires_at = now() - interval '1 minute'");
    await expect(s.rpc(staff, 'wedora_join', { p_code: code, p_person: '' })).rejects.toThrow('bad_code');
    const fresh = await s.rpc<string>(owner, 'wedora_invite');
    const me = await s.rpc<Me>(staff, 'wedora_join', { p_code: ` ${fresh.slice(0, 5).toLowerCase()}-${fresh.slice(5)} `, p_person: 'Elif' });
    expect(me.members.map((m) => [m.name, m.role])).toEqual([['Sahip', 'owner'], ['Elif', 'staff']]);
    const late = await s.addUser('gec@example.com');
    await expect(s.rpc(late, 'wedora_join', { p_code: fresh, p_person: '' })).rejects.toThrow('bad_code');
    await expect(s.rpc(rival, 'wedora_join', { p_code: await s.rpc<string>(owner, 'wedora_invite'), p_person: '' })).rejects.toThrow('already_member');
  });
  it('davet ve üye çıkarma yalnızca sahibindir', async () => {
    await expect(s.rpc(staff, 'wedora_invite')).rejects.toThrow('owner_only');
    await expect(s.rpc(staff, 'wedora_remove_member', { p_user: owner })).rejects.toThrow('owner_only');
  });
  it('bir işletme diğerinin kaydını göremez ve değiştiremez', async () => {
    await s.rpc(owner, 'wedora_push', { p_changes: [change('c1', { name: 'Ayşe' })] });
    expect(await s.rpc(staff, 'wedora_pull', { p_since: 0 })).toMatchObject([{ id: 'c1', data: { name: 'Ayşe' } }]);
    expect(await s.rpc(rival, 'wedora_pull', { p_since: 0 })).toEqual([]);
    await s.rpc(rival, 'wedora_push', { p_changes: [change('c1', { name: 'Ele geçti' }, 9)] });
    expect(await s.rpc(owner, 'wedora_pull', { p_since: 0 })).toMatchObject([{ data: { name: 'Ayşe' } }]);
    await s.rpc(rival, 'wedora_remove_member', { p_user: staff });
    expect((await s.rpc<Me>(owner, 'wedora_me')).members).toHaveLength(2);
  });
  it('son düzenleyen kazanır, geç gelen eski değişiklik yenisini ezmez', async () => {
    await s.rpc(owner, 'wedora_push', { p_changes: [change('c1', { name: 'Yeni' }, 5)] });
    await s.rpc(staff, 'wedora_push', { p_changes: [change('c1', { name: 'Eski' }, 3)] });
    expect(await s.rpc(owner, 'wedora_pull', { p_since: 0 })).toMatchObject([{ data: { name: 'Yeni' } }]);
  });
  it('saati ileri olan telefon kaydı kilitleyemez', async () => {
    await s.rpc(staff, 'wedora_push', { p_changes: [{ ...change('c2', { v: 1 }), at: '2099-01-01T00:00:00Z' }] });
    await s.rpc(owner, 'wedora_push', { p_changes: [{ ...change('c2', { v: 2 }), at: new Date(Date.now() + 60000).toISOString() }] });
    expect((await s.rpc<{ id: string; data: unknown }[]>(owner, 'wedora_pull', { p_since: 0 })).find((r) => r.id === 'c2')!.data).toEqual({ v: 2 });
  });
  it('sayfa sayfa çekerken kayıt atlamaz', async () => {
    await s.rpc(owner, 'wedora_push', { p_changes: Array.from({ length: 25 }, (_, i) => change(`p${i}`, { i }, 6)) });
    const seen = new Set<string>();
    for (let since = 0; ;) {
      const page = await s.rpc<{ id: string; rev: number }[]>(staff, 'wedora_pull', { p_since: since, p_limit: 10 });
      if (!page.length) break;
      page.forEach((r) => seen.add(r.id));
      since = page.at(-1)!.rev;
    }
    expect(seen.size).toBe(27);
  });
  it('bozuk ve aşırı büyük isteği reddeder', async () => {
    await expect(s.rpc(owner, 'wedora_push', { p_changes: [{ list: 'sizan', id: 'x', data: {}, at: at(0) }] })).rejects.toThrow(/check constraint/);
    await expect(s.rpc(owner, 'wedora_push', { p_changes: [change('big', { t: 'x'.repeat(70000) })] })).rejects.toThrow('record_too_big');
    await expect(s.rpc(owner, 'wedora_push', { p_changes: Array.from({ length: 501 }, (_, i) => change(`n${i}`, {})) })).rejects.toThrow('bad_request');
  });
  it('çıkarılan personel artık okuyamaz', async () => {
    await s.rpc(owner, 'wedora_remove_member', { p_user: staff });
    await expect(s.rpc(staff, 'wedora_pull', { p_since: 0 })).rejects.toThrow('not_a_member');
  });
  it('sahip hesabını silince işletme de silinir, rakibinki durur', async () => {
    await s.rpc(owner, 'wedora_delete_account');
    const left = await s.db.query<{ name: string }>('select name from wedora.shops');
    expect(left.rows.map((r) => r.name)).toEqual(['Rakip']);
    expect((await s.db.query('select 1 from auth.users where id = $1', [owner])).rows).toHaveLength(0);
    expect((await s.db.query('select 1 from wedora.records where shop_id not in (select id from wedora.shops)')).rows).toHaveLength(0);
  });
});

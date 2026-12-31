/** Supabase'in kimlik katmanını taklit eden bellek içi Postgres; göçün kendisi olduğu gibi çalışır. */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../supabase/migrations/', import.meta.url);

export async function startServer() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text, meta jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.user', true), '')::uuid $$;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  const addUser = async (email: string, password = '', meta: unknown = {}) =>
    (await db.query<{ id: string }>('insert into auth.users (email, password, meta) values ($1, $2, $3) returning id', [email, password, JSON.stringify(meta)])).rows[0]!.id;
  /** Uygulamanın yaptığı gibi: giriş yapmış kullanıcının yetkisiyle tek işlev çağrısı. */
  const rpc = <T = unknown>(user: string | null, name: string, args: Record<string, unknown> = {}): Promise<T> =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('app.user', $1, true)", [user ?? '']);
      await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
      const keys = Object.keys(args);
      const list = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
      const values = keys.map((k) => (typeof args[k] === 'object' && args[k] !== null ? JSON.stringify(args[k]) : args[k]));
      return (await tx.query<{ r: T }>(`select public.${name}(${list}) as r`, values)).rows[0]!.r;
    });
  const as = (user: string | null) => ({ rpc: <T = unknown>(name: string, args?: Record<string, unknown>) => rpc<T>(user, name, args) });
  return { db, addUser, rpc, as };
}

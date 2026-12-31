-- Wedora üyelik ve eşitleme.
-- Tablolar API'ye kapalı "wedora" şemasındadır; uygulama yalnızca aşağıdaki public.wedora_* işlevlerini çağırabilir.
-- Her işlev çağıranın kim olduğunu auth.uid() ile bulur; işletme kimliği istemciden alınmaz.

create schema if not exists wedora;
revoke all on schema wedora from public;

create table wedora.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  -- Her yazmada artar. Satır kilidi yazmaları sıraya sokar; böylece küçük numaralı kayıt sonradan görünüp atlanamaz.
  rev bigint not null default 0,
  created_at timestamptz not null default now()
);

create table wedora.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  shop_id uuid not null references wedora.shops (id) on delete cascade,
  role text not null check (role in ('owner', 'staff')),
  name text not null default '' check (char_length(name) <= 120),
  joined_at timestamptz not null default now()
);
create index members_shop on wedora.members (shop_id);
create unique index one_owner on wedora.members (shop_id) where role = 'owner';

create table wedora.invites (
  code text primary key,
  shop_id uuid not null references wedora.shops (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);
create index invites_shop on wedora.invites (shop_id);

create table wedora.records (
  shop_id uuid not null references wedora.shops (id) on delete cascade,
  list text not null check (list in ('products', 'maintenance', 'customers', 'rentals', 'entries', 'appointments', 'staff', 'jobs', 'services', 'resources', 'settings')),
  id text not null check (char_length(id) between 1 and 64),
  data jsonb,
  deleted boolean not null default false,
  edited_at timestamptz not null,
  rev bigint not null,
  primary key (shop_id, list, id),
  check (deleted or data is not null)
);
create unique index records_rev on wedora.records (shop_id, rev);

-- Şema zaten kapalı; bu ikinci kilit, şema yanlışlıkla açılırsa da satırları gizler.
alter table wedora.shops enable row level security;
alter table wedora.members enable row level security;
alter table wedora.invites enable row level security;
alter table wedora.records enable row level security;

create function wedora.current_member() returns wedora.members
language plpgsql stable security definer set search_path = '' as $$
declare m wedora.members;
begin
  select * into m from wedora.members where user_id = auth.uid();
  if not found then raise exception 'not_a_member' using errcode = '42501'; end if;
  return m;
end $$;

create function public.wedora_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'shopId', s.id, 'shopName', s.name, 'role', m.role, 'userId', m.user_id,
    'members', (select jsonb_agg(jsonb_build_object('id', x.user_id, 'name', x.name, 'role', x.role) order by x.role, x.joined_at)
                from wedora.members x where x.shop_id = s.id))
  from wedora.members m join wedora.shops s on s.id = m.shop_id
  where m.user_id = auth.uid();
$$;

-- Bağlantı kesilip yeniden denenirse ikinci işletme açılmaz.
create function public.wedora_create_shop(p_shop text, p_person text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare new_shop uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  if not exists (select 1 from wedora.members where user_id = auth.uid()) then
    insert into wedora.shops (name) values (btrim(p_shop)) returning id into new_shop;
    insert into wedora.members (user_id, shop_id, role, name) values (auth.uid(), new_shop, 'owner', left(btrim(coalesce(p_person, '')), 120));
  end if;
  return public.wedora_me();
end $$;

create function public.wedora_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare m wedora.members := wedora.current_member(); new_code text;
begin
  if m.role <> 'owner' then raise exception 'owner_only' using errcode = '42501'; end if;
  delete from wedora.invites where shop_id = m.shop_id or expires_at < now();
  new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into wedora.invites (code, shop_id) values (new_code, m.shop_id);
  return new_code;
end $$;

create function public.wedora_join(p_code text, p_person text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if exists (select 1 from wedora.members where user_id = auth.uid()) then raise exception 'already_member'; end if;
  -- Kod tek kullanımlıktır; silme, aynı anda gelen ikinci kişiyi de dışarıda bırakır.
  delete from wedora.invites where code = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')) and expires_at >= now() returning shop_id into target;
  if target is null then raise exception 'bad_code'; end if;
  insert into wedora.members (user_id, shop_id, role, name) values (auth.uid(), target, 'staff', left(btrim(coalesce(p_person, '')), 120));
  return public.wedora_me();
end $$;

create function public.wedora_remove_member(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m wedora.members := wedora.current_member();
begin
  if m.role <> 'owner' then raise exception 'owner_only' using errcode = '42501'; end if;
  delete from wedora.members where user_id = p_user and shop_id = m.shop_id and role = 'staff';
  return public.wedora_me();
end $$;

-- p_changes: [{list, id, data, deleted, at}]. Aynı kaydı iki telefon değiştirdiyse son düzenleyen kazanır.
create function public.wedora_push(p_changes jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare m wedora.members := wedora.current_member(); c jsonb; r bigint; stamp timestamptz; gone boolean;
begin
  if jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) > 500 then raise exception 'bad_request'; end if;
  select rev into r from wedora.shops where id = m.shop_id for update;
  for c in select value from jsonb_array_elements(p_changes) loop
    if octet_length(c::text) > 65536 then raise exception 'record_too_big'; end if;
    -- Saati ileri kalmış telefon herkesi ezmesin.
    stamp := least(coalesce((c ->> 'at')::timestamptz, now()), now());
    gone := coalesce((c ->> 'deleted')::boolean, false);
    r := r + 1;
    insert into wedora.records as t (shop_id, list, id, data, deleted, edited_at, rev)
    values (m.shop_id, c ->> 'list', c ->> 'id', case when gone then null else c -> 'data' end, gone, stamp, r)
    on conflict (shop_id, list, id) do update
      set data = excluded.data, deleted = excluded.deleted, edited_at = excluded.edited_at, rev = excluded.rev
      where t.edited_at <= excluded.edited_at;
  end loop;
  update wedora.shops set rev = r where id = m.shop_id;
  return r;
end $$;

create function public.wedora_pull(p_since bigint, p_limit int default 500) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m wedora.members := wedora.current_member();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('list', x.list, 'id', x.id, 'data', x.data, 'deleted', x.deleted, 'at', x.edited_at, 'rev', x.rev) order by x.rev)
    from (select * from wedora.records where shop_id = m.shop_id and rev > p_since order by rev limit least(greatest(p_limit, 1), 1000)) x), '[]'::jsonb);
end $$;

-- App Store, hesabın uygulama içinden silinebilmesini şart koşar. İşletme sahibi silinirse işletmenin bütün kayıtları da silinir.
create function public.wedora_delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  delete from wedora.shops s using wedora.members m where m.user_id = auth.uid() and m.role = 'owner' and s.id = m.shop_id;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on all functions in schema wedora from public;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'wedora\_%' loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

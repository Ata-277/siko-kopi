-- =====================================================================
-- Siko Kopi: kafe lengkap (jam buka, stok, voucher, stempel, ulasan, reservasi, akun).
-- Jalankan SETELAH 20261224020000_racikan.sql. Aman dijalankan ulang.
-- =====================================================================
begin;

-- ---------- 1. Menu: kategori, stok, info ------------------------------
alter table public.products add column if not exists category text not null default 'kopi';
alter table public.products add column if not exists is_available boolean not null default true;
alter table public.products add column if not exists is_hidden boolean not null default false;
alter table public.products add column if not exists kcal integer;
alter table public.products add column if not exists tasting text;
alter table public.products add column if not exists allergens text;
alter table public.products add column if not exists created_by uuid references auth.users (id) on delete set null;
alter table public.products add column if not exists created_at timestamptz not null default now();
do $$ begin
  alter table public.products add constraint products_category_check
    check (category in ('kopi', 'non_kopi', 'teh', 'makanan', 'paket', 'merch')) not valid;
exception when duplicate_object then null; end $$;
-- Hanya menu asli (bukan data uji "... Varian 13"), dan hanya yang belum diatur admin.
update public.products set category = case when name ~* '(matcha|teh|tea)' then 'teh' else 'non_kopi' end
where category = 'kopi' and name !~ ' Varian [0-9]+$' and name ~* '(matcha|teh|tea|chocolate|cokelat)' and created_by is null;

-- id otomatis (juga dibuat di 20261221030000_admin_menu.sql).
do $$
declare v_max bigint;
begin
  if (select column_default from information_schema.columns
      where table_schema = 'public' and table_name = 'products' and column_name = 'id') is null
     and pg_get_serial_sequence('public.products', 'id') is null then
    create sequence if not exists public.products_id_seq owned by public.products.id;
    alter table public.products alter column id set default nextval('public.products_id_seq');
  end if;
  select coalesce(max(id), 0) into v_max from public.products;
  perform setval(pg_get_serial_sequence('public.products', 'id'), greatest(v_max, 1), v_max > 0);
end $$;

revoke insert, update, delete on public.products from anon, authenticated;
grant select on public.products, public.menu_options, public.branches to anon, authenticated;
drop policy if exists products_read_guest on public.products;
create policy products_read_guest on public.products for select to anon using (true);
drop policy if exists menu_options_read_guest on public.menu_options;
create policy menu_options_read_guest on public.menu_options for select to anon using (true);
drop policy if exists branches_read_guest on public.branches;
create policy branches_read_guest on public.branches for select to anon using (true);
grant execute on function public.todays_promos() to anon;

-- Tambah (p_id null) atau ubah menu.
create or replace function public.admin_save_product(p_id bigint, p_data jsonb)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := trim(coalesce(p_data ->> 'name', ''));
  v_price integer := (p_data ->> 'price')::integer;
  v_desc text := nullif(trim(coalesce(p_data ->> 'description', '')), '');
  v_image text := nullif(trim(coalesce(p_data ->> 'image', '')), '');
  v_emoji text := nullif(trim(coalesce(p_data ->> 'emoji', '')), '');
  v_category text := coalesce(p_data ->> 'category', 'kopi');
  v_kcal integer := nullif(p_data ->> 'kcal', '')::integer;
  v_tasting text := nullif(trim(coalesce(p_data ->> 'tasting', '')), '');
  v_allergens text := nullif(trim(coalesce(p_data ->> 'allergens', '')), '');
  v_row public.products;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if char_length(v_name) not between 2 and 40 or v_name ~ ' Varian [0-9]+$' then raise exception 'invalid_name'; end if;
  if exists (select 1 from public.products where lower(name) = lower(v_name) and id is distinct from p_id) then
    raise exception 'duplicate_name';
  end if;
  if v_price is null or v_price not between 1000 and 1000000 or v_price % 500 <> 0 then raise exception 'invalid_price'; end if;
  if char_length(coalesce(v_desc, '')) > 140 then raise exception 'invalid_description'; end if;
  if char_length(coalesce(v_emoji, '')) > 8 then raise exception 'invalid_emoji'; end if;
  if v_image is not null and (v_image !~ '^https://' or char_length(v_image) > 500) then raise exception 'invalid_image'; end if;
  if v_category not in ('kopi', 'non_kopi', 'teh', 'makanan', 'paket', 'merch') then raise exception 'invalid_category'; end if;
  if v_kcal is not null and v_kcal not between 0 and 3000 then raise exception 'invalid_kcal'; end if;
  if char_length(coalesce(v_tasting, '')) > 60 or char_length(coalesce(v_allergens, '')) > 80 then raise exception 'invalid_info'; end if;

  if p_id is null then
    insert into public.products (name, price, description, image, emoji, category, kcal, tasting, allergens, created_by)
    values (v_name, v_price, v_desc, v_image, v_emoji, v_category, v_kcal, v_tasting, v_allergens, auth.uid())
    returning * into v_row;
  else
    update public.products
    set name = v_name, price = v_price, description = v_desc, image = v_image, emoji = v_emoji,
        category = v_category, kcal = v_kcal, tasting = v_tasting, allergens = v_allergens
    where id = p_id returning * into v_row;
    if not found then raise exception 'product_not_found'; end if;
  end if;
  return v_row;
end;
$$;

create or replace function public.admin_set_product_flags(p_id bigint, p_available boolean, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  update public.products set is_available = p_available, is_hidden = p_hidden where id = p_id;
end;
$$;

-- Bucket foto menu (juga dibuat di 20261221030000_admin_menu.sql).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu', 'menu', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "menu_admin_insert" on storage.objects;
create policy "menu_admin_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu' and public.is_admin());

-- ---------- 2. Info kafe & jam buka ------------------------------------
-- hours: 7 isi, mulai Minggu. {"open":"08:00","close":"22:00"} atau null kalau libur.
-- Tutup lewat tengah malam boleh (close lebih kecil dari open). 00:00-00:00 = 24 jam.
create table if not exists public.cafe_info (
  branch_id uuid primary key references public.branches (id) on delete cascade,
  hours jsonb not null check (jsonb_typeof(hours) = 'array' and jsonb_array_length(hours) = 7),
  is_paused boolean not null default false,
  delivery_paused boolean not null default false,
  about text check (char_length(about) <= 300),
  address text check (char_length(address) <= 200),
  maps_url text check (maps_url ~ '^https://' and char_length(maps_url) <= 300),
  whatsapp text check (whatsapp ~ '^62[0-9]{8,13}$'),
  facilities text[] not null default '{}'
);
insert into public.cafe_info (branch_id, hours)
select id, (select jsonb_agg('{"open":"08:00","close":"22:00"}'::jsonb) from generate_series(1, 7))
from public.branches
on conflict (branch_id) do nothing;

-- Waktu tutup kalau kafe buka pada saat p_at, atau null kalau tutup.
create or replace function public.cafe_closes_at(p_hours jsonb, p_at timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_local timestamp := p_at at time zone 'Asia/Jakarta';
  v_day date;
  v_h jsonb;
  v_open timestamp;
  v_close timestamp;
begin
  for back in 0..1 loop
    v_day := v_local::date - back;
    v_h := p_hours -> extract(dow from v_day)::integer;
    if jsonb_typeof(v_h) is distinct from 'object' then continue; end if;
    v_open := v_day + (v_h ->> 'open')::time;
    v_close := v_day + (v_h ->> 'close')::time;
    if v_close <= v_open then v_close := v_close + interval '1 day'; end if;
    if v_local >= v_open and v_local < v_close then
      return v_close at time zone 'Asia/Jakarta';
    end if;
  end loop;
  return null;
end;
$$;

create or replace function public.cafe_status(p_branch_id uuid)
returns table (is_open boolean, is_paused boolean, delivery_paused boolean, closes_at timestamptz, opens_at timestamptz, active_orders integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_info public.cafe_info;
  v_h jsonb;
  v_open timestamptz;
begin
  select * into v_info from public.cafe_info ci where ci.branch_id = p_branch_id;
  if not found then return; end if;
  closes_at := public.cafe_closes_at(v_info.hours, now());
  is_paused := v_info.is_paused;
  delivery_paused := v_info.delivery_paused;
  is_open := closes_at is not null and not v_info.is_paused;
  if closes_at is null then
    for ahead in 0..7 loop
      v_h := v_info.hours -> extract(dow from (now() at time zone 'Asia/Jakarta')::date + ahead)::integer;
      if jsonb_typeof(v_h) is distinct from 'object' then continue; end if;
      v_open := ((now() at time zone 'Asia/Jakarta')::date + ahead + (v_h ->> 'open')::time) at time zone 'Asia/Jakarta';
      if v_open > now() then opens_at := v_open; exit; end if;
    end loop;
  end if;
  -- Pesanan lama yang tidak pernah ditutup tidak dihitung sebagai antrean.
  select count(*)::integer into active_orders from public.orders o
  where o.branch_id = p_branch_id and o.status in ('new', 'confirmed', 'preparing')
    and o.created_at > now() - interval '3 hours'
    and (o.pickup_at is null or o.pickup_at < now() + interval '30 minutes');
  return next;
end;
$$;

-- ---------- 3. Isi yang ditulis admin ----------------------------------
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  body text not null check (char_length(body) between 3 and 140),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists public.cafe_events (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 3 and 60),
  description text check (char_length(description) <= 300),
  starts_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists public.promo_codes (
  code text primary key check (code ~ '^[A-Z0-9]{3,15}$'),
  description text not null check (char_length(description) <= 80),
  kind text not null check (kind in ('amount', 'percent')),
  value integer not null check (value > 0 and (kind = 'amount' or value <= 100)),
  max_discount integer check (max_discount > 0),
  min_total integer not null default 0 check (min_total >= 0),
  max_uses integer check (max_uses > 0),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.promo_redemptions (
  code text not null references public.promo_codes (code) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  order_id bigint not null references public.orders (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (code, user_id)
);
-- Kode yang sudah disebut di notifikasi promo aplikasi, sekarang benar-benar berlaku.
insert into public.promo_codes (code, description, kind, value, max_discount)
values ('SENJA20', 'Diskon 20%, maksimal Rp10.000. Sekali per akun.', 'percent', 20, 10000)
on conflict (code) do nothing;

alter table public.cafe_info enable row level security;
alter table public.announcements enable row level security;
alter table public.cafe_events enable row level security;
alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;
revoke all on public.cafe_info, public.announcements, public.cafe_events, public.promo_codes, public.promo_redemptions from anon, authenticated;
grant select on public.cafe_info, public.announcements, public.cafe_events to anon, authenticated;
grant update on public.cafe_info to authenticated;
grant insert, update, delete on public.announcements, public.cafe_events to authenticated;
grant select, insert, update, delete on public.promo_codes to authenticated;
do $$
declare t text;
begin
  foreach t in array array['cafe_info', 'announcements', 'cafe_events'] loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_read', t);
  end loop;
  foreach t in array array['cafe_info', 'announcements', 'cafe_events', 'promo_codes'] loop
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin', t);
  end loop;
end $$;

-- ---------- 4. Notifikasi umum -----------------------------------------
-- screen = halaman yang dibuka saat notifikasi diketuk (null = aturan pesanan).
alter table public.notifications add column if not exists screen text;
alter table public.profiles add column if not exists promo_notif boolean not null default true;
grant update (promo_notif) on public.profiles to authenticated;

create or replace function public.notify_user(p_user uuid, p_kind text, p_title text, p_body text, p_screen text, p_dedupe text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (recipient_id, kind, title, body, screen, dedupe_key)
  values (p_user, p_kind, p_title, p_body, p_screen, p_dedupe)
  on conflict (dedupe_key) do nothing;
$$;

create or replace function public.notify_admins(p_branch uuid, p_kind text, p_title text, p_body text, p_screen text, p_dedupe text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (recipient_id, kind, title, body, screen, dedupe_key)
  select ab.admin_id, p_kind, p_title, p_body, p_screen, p_dedupe || ':' || ab.admin_id
  from public.admin_branches ab where ab.branch_id = p_branch
  on conflict (dedupe_key) do nothing;
$$;

-- Push: admin dibawa ke daftar pesanan baru, notifikasi lain ke halamannya sendiri.
create or replace function public.send_push_for_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_screen text := coalesce(new.screen, case
    when new.order_id is null then '/notifikasi'
    when new.kind like 'admin\_%' then '/admin?bucket=new'
    else '/pesanan/' || (select o.code from public.orders o where o.id = new.order_id)
  end);
  v_messages jsonb;
begin
  select jsonb_agg(jsonb_build_object(
           'to', t.token, 'title', new.title, 'body', new.body, 'sound', 'default', 'priority', 'high',
           'channelId', case when new.kind = 'promo' then 'siko-promo' else 'siko-pesanan' end,
           'data', jsonb_build_object('screen', v_screen, 'orderId', coalesce(new.order_id::text, ''), 'notificationId', new.id)))
  into v_messages
  from public.push_tokens t where t.user_id = new.recipient_id;
  if v_messages is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_messages,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  end if;
  return new;
exception when others then
  raise warning 'push gagal: %', sqlerrm;
  return new;
end;
$$;

-- Pengumuman ke semua pelanggan yang mengizinkan notifikasi promo.
create or replace function public.admin_broadcast(p_title text, p_body text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_count integer;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if char_length(trim(p_title)) not between 3 and 60 or char_length(trim(p_body)) not between 3 and 140 then
    raise exception 'invalid_message';
  end if;
  insert into public.notifications (recipient_id, kind, title, body, screen, dedupe_key)
  select p.id, 'promo', trim(p_title), trim(p_body), '/', 'broadcast:' || gen_random_uuid()
  from public.profiles p where p.role = 'customer' and p.promo_notif;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------- 5. Voucher, stempel, referral ------------------------------
create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  kind text not null check (kind in ('amount', 'percent', 'free_drink')),
  value integer not null default 0,
  max_discount integer,
  min_total integer not null default 0,
  dedupe_key text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_order_id bigint references public.orders (id) on delete set null,
  gift_code text unique,
  created_at timestamptz not null default now()
);
create index if not exists vouchers_user_idx on public.vouchers (user_id, expires_at);
create table if not exists public.loyalty (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cups integer not null default 0,
  referral_code text not null unique default 'SIKO' || upper(substr(md5(gen_random_uuid()::text), 1, 6))
);
create table if not exists public.referrals (
  referred_id uuid primary key references auth.users (id) on delete cascade,
  referrer_id uuid not null references auth.users (id) on delete cascade,
  rewarded_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.vouchers enable row level security;
alter table public.loyalty enable row level security;
alter table public.referrals enable row level security;
revoke all on public.vouchers, public.loyalty, public.referrals from anon, authenticated;
grant select on public.vouchers to authenticated;
drop policy if exists vouchers_read_own on public.vouchers;
create policy vouchers_read_own on public.vouchers for select to authenticated using (user_id = auth.uid());

-- Rumus potongan. Aplikasi memakai rumus yang sama (src/lib/rewards.ts) hanya untuk pratinjau.
create or replace function public.discount_amount(p_kind text, p_value integer, p_max integer, p_min integer, p_subtotal integer, p_max_drink integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_subtotal < coalesce(p_min, 0) then 0
    when p_kind = 'amount' then least(p_value, p_subtotal)
    when p_kind = 'percent' then least(round(p_subtotal * p_value / 100.0)::integer, coalesce(p_max, p_subtotal))
    when p_kind = 'free_drink' then least(p_max_drink, coalesce(p_max, p_max_drink))
    else 0
  end;
$$;

create or replace function public.check_promo_code(p_code text)
returns public.promo_codes
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_promo public.promo_codes;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_promo from public.promo_codes where code = upper(trim(p_code));
  if not found or not v_promo.is_active then raise exception 'promo_invalid'; end if;
  if v_promo.expires_at <= now() then raise exception 'promo_expired'; end if;
  if exists (select 1 from public.promo_redemptions r where r.code = v_promo.code and r.user_id = auth.uid()) then
    raise exception 'promo_used';
  end if;
  if v_promo.max_uses is not null
     and (select count(*) from public.promo_redemptions r where r.code = v_promo.code) >= v_promo.max_uses then
    raise exception 'promo_full';
  end if;
  return v_promo;
end;
$$;

create or replace function public.issue_voucher(p_user uuid, p_title text, p_kind text, p_value integer, p_max integer, p_min integer, p_days integer, p_dedupe text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.vouchers (user_id, title, kind, value, max_discount, min_total, expires_at, dedupe_key)
  values (p_user, p_title, p_kind, p_value, p_max, p_min, now() + make_interval(days => p_days), p_dedupe)
  on conflict (dedupe_key) do nothing;
  if found then
    perform public.notify_user(p_user, 'reward', 'Kamu dapat voucher!', p_title || '. Berlaku ' || p_days || ' hari.', '/hadiah', 'voucher:' || p_dedupe);
  end if;
end;
$$;

-- Hadiah dihitung saat pesanan selesai; voucher dan kode kembali kalau pesanan batal.
create or replace function public.on_order_closed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cups integer;
  v_before integer;
  v_after integer;
  v_week text := to_char(now() at time zone 'Asia/Jakarta', 'IYYY-IW');
  v_ref public.referrals;
begin
  if new.status = old.status then return null; end if;
  if new.status in ('rejected', 'cancelled') then
    update public.vouchers set used_at = null, used_order_id = null where used_order_id = new.id;
    delete from public.promo_redemptions where order_id = new.id;
    return null;
  end if;
  if new.status <> 'completed' or new.user_id is null then return null; end if;

  select coalesce(sum(oi.quantity), 0) into v_cups
  from public.order_items oi left join public.products p on p.id = oi.product_id
  where oi.order_id = new.id and coalesce(p.category, 'kopi') not in ('makanan', 'merch');
  insert into public.loyalty (user_id, cups) values (new.user_id, v_cups)
  on conflict (user_id) do update set cups = public.loyalty.cups + excluded.cups
  returning cups into v_after;
  v_before := v_after - v_cups;

  -- 10 gelas = 1 gratis.
  for n in (v_before / 10 + 1)..(v_after / 10) loop
    perform public.issue_voucher(new.user_id, 'Gratis 1 minuman', 'free_drink', 0, 35000, 0, 30, 'stempel:' || new.user_id || ':' || n);
  end loop;
  if v_before < 20 and v_after >= 20 then
    perform public.issue_voucher(new.user_id, 'Bonus naik Silver', 'amount', 10000, null, 0, 30, 'tier:silver:' || new.user_id);
  end if;
  if v_before < 50 and v_after >= 50 then
    perform public.issue_voucher(new.user_id, 'Bonus naik Gold', 'amount', 25000, null, 0, 30, 'tier:gold:' || new.user_id);
  end if;
  -- Misi mingguan: 3 pesanan selesai (Senin-Minggu WIB).
  if (select count(*) from public.orders o where o.user_id = new.user_id and o.status = 'completed'
      and to_char(o.created_at at time zone 'Asia/Jakarta', 'IYYY-IW') = v_week) >= 3 then
    perform public.issue_voucher(new.user_id, 'Misi 3x minggu ini', 'amount', 15000, null, 30000, 14, 'misi:' || v_week || ':' || new.user_id);
  end if;
  -- Ajak teman: keduanya dapat setelah pesanan pertama teman selesai.
  update public.referrals set rewarded_at = now()
  where referred_id = new.user_id and rewarded_at is null returning * into v_ref;
  if found then
    perform public.issue_voucher(v_ref.referred_id, 'Bonus diajak teman', 'amount', 10000, null, 20000, 30, 'ref:baru:' || v_ref.referred_id);
    perform public.issue_voucher(v_ref.referrer_id, 'Bonus ajak teman', 'amount', 10000, null, 20000, 30, 'ref:ajak:' || v_ref.referred_id);
  end if;
  return null;
end;
$$;
drop trigger if exists orders_on_closed on public.orders;
create trigger orders_on_closed after update of status on public.orders
  for each row execute function public.on_order_closed();

-- Gelas dari pesanan yang sudah selesai sebelum fitur ini ikut dihitung (sekali saja).
insert into public.loyalty (user_id, cups)
select o.user_id, sum(oi.quantity)
from public.orders o join public.order_items oi on oi.order_id = o.id
where o.status = 'completed' and o.user_id is not null group by o.user_id
on conflict (user_id) do nothing;

create or replace function public.my_loyalty()
returns table (cups integer, referral_code text, was_referred boolean, week_orders integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into public.loyalty (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  return query
  select l.cups, l.referral_code,
         exists (select 1 from public.referrals r where r.referred_id = auth.uid()),
         (select count(*)::integer from public.orders o where o.user_id = auth.uid() and o.status = 'completed'
          and to_char(o.created_at at time zone 'Asia/Jakarta', 'IYYY-IW') = to_char(now() at time zone 'Asia/Jakarta', 'IYYY-IW'))
  from public.loyalty l where l.user_id = auth.uid();
end;
$$;

create or replace function public.apply_referral(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_referrer uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select user_id into v_referrer from public.loyalty where referral_code = upper(trim(p_code));
  if not found then raise exception 'referral_invalid'; end if;
  if v_referrer = auth.uid() then raise exception 'referral_self'; end if;
  if exists (select 1 from public.orders where user_id = auth.uid() and status = 'completed') then
    raise exception 'referral_not_new';
  end if;
  insert into public.referrals (referred_id, referrer_id) values (auth.uid(), v_referrer) on conflict do nothing;
  if not found then raise exception 'referral_used'; end if;
end;
$$;

-- Traktir teman: voucher dikunci dengan kode sampai diklaim atau dibatalkan.
create or replace function public.gift_voucher(p_id uuid, p_cancel boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_code text;
begin
  update public.vouchers
  set gift_code = case when p_cancel then null else coalesce(gift_code, 'KADO' || upper(substr(md5(gen_random_uuid()::text), 1, 8))) end
  where id = p_id and user_id = auth.uid() and used_at is null and expires_at > now()
  returning gift_code into v_code;
  if not found then raise exception 'voucher_invalid'; end if;
  return v_code;
end;
$$;

create or replace function public.claim_voucher(p_code text)
returns public.vouchers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.vouchers;
  v_new public.vouchers;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_old from public.vouchers
  where gift_code = upper(trim(p_code)) and used_at is null and expires_at > now() for update;
  if not found then raise exception 'gift_invalid'; end if;
  if v_old.user_id = auth.uid() then raise exception 'gift_self'; end if;
  update public.vouchers set user_id = auth.uid(), gift_code = null where id = v_old.id returning * into v_new;
  perform public.notify_user(v_old.user_id, 'reward', 'Kadomu sudah diterima', v_old.title || ' sudah diklaim temanmu.', '/hadiah', 'kado:' || v_old.id || ':' || auth.uid());
  return v_new;
end;
$$;

-- ---------- 6. Pesanan: jadwal, meja, antrean, potongan ------------------
alter table public.orders add column if not exists pickup_at timestamptz;
alter table public.orders add column if not exists table_no text;
alter table public.orders add column if not exists tumbler boolean not null default false;
alter table public.orders add column if not exists no_straw boolean not null default false;
alter table public.orders add column if not exists queue_date date;
alter table public.orders add column if not exists queue_no integer;
alter table public.orders add column if not exists subtotal integer;
alter table public.orders add column if not exists discount integer not null default 0;
alter table public.orders add column if not exists discount_label text;
create unique index if not exists orders_queue_key on public.orders (branch_id, queue_date, queue_no);

drop function if exists public.place_order(uuid, public.fulfillment_method, jsonb, text, text);
create or replace function public.place_order(
  p_branch_id uuid,
  p_fulfillment public.fulfillment_method,
  p_items jsonb,
  p_delivery_address text default null,
  p_note text default null,
  p_extra jsonb default '{}'::jsonb
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_item jsonb;
  v_product record;
  v_qty integer;
  v_total integer := 0;
  v_summary text[] := '{}';
  v_name text;
  v_options text[];
  v_price integer;
  v_custom jsonb;
  v_item_note text;
  v_info public.cafe_info;
  v_pickup timestamptz := nullif(p_extra ->> 'pickup_at', '')::timestamptz;
  v_code text := upper(nullif(trim(coalesce(p_extra ->> 'promo_code', '')), ''));
  v_voucher public.vouchers;
  v_promo public.promo_codes;
  v_max_drink integer := 0;
  v_discount integer := 0;
  v_tumbler integer := 0;
  v_label text;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.branches where id = p_branch_id and is_active) then
    raise exception 'invalid_branch';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid_items';
  end if;
  if p_fulfillment = 'delivery' and length(trim(coalesce(p_delivery_address, ''))) < 10 then
    raise exception 'address_required';
  end if;

  -- Jam buka. Di luar jam buka hanya boleh pesan untuk diambil nanti.
  select * into v_info from public.cafe_info where branch_id = p_branch_id;
  if found then
    if v_info.is_paused then
      raise exception 'cafe_closed';
    end if;
    if p_fulfillment = 'delivery' and v_info.delivery_paused then
      raise exception 'delivery_paused';
    end if;
    if public.cafe_closes_at(v_info.hours, coalesce(v_pickup, now())) is null then
      raise exception '%', case when v_pickup is null then 'cafe_closed' else 'schedule_closed' end;
    end if;
  end if;
  if v_pickup is not null and (p_fulfillment <> 'takeaway'
      or v_pickup < now() + interval '9 minutes' or v_pickup > now() + interval '7 days') then
    raise exception 'invalid_schedule';
  end if;

  select coalesce(nullif(p.nickname, ''), nullif(p.full_name, ''), 'Pelanggan')
  into v_name from public.profiles p where p.id = v_uid;

  -- Kunci per cabang per hari supaya dua pesanan bersamaan tidak dapat nomor antrean yang sama.
  perform pg_advisory_xact_lock(hashtext(p_branch_id::text || v_today::text));
  insert into public.orders (user_id, branch_id, fulfillment, status, payment_status,
                             customer_name, delivery_address, note, summary, total,
                             pickup_at, table_no, tumbler, no_straw, queue_date, queue_no)
  values (v_uid, p_branch_id, p_fulfillment, 'new', 'unpaid',
          coalesce(v_name, 'Pelanggan'),
          case when p_fulfillment = 'delivery' then left(trim(p_delivery_address), 200) end,
          nullif(left(trim(coalesce(p_note, '')), 200), ''),
          '', 0,
          v_pickup,
          case when p_fulfillment = 'dine_in' then nullif(left(trim(coalesce(p_extra ->> 'table_no', '')), 10), '') end,
          p_fulfillment <> 'delivery' and coalesce((p_extra ->> 'tumbler')::boolean, false),
          coalesce((p_extra ->> 'no_straw')::boolean, false),
          v_today,
          (select coalesce(max(o.queue_no), 0) + 1 from public.orders o
           where o.branch_id = p_branch_id and o.queue_date = v_today))
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty not between 1 and 50 then
      raise exception 'invalid_quantity';
    end if;
    select pr.id, pr.name, pr.category, pr.is_available, coalesce(tp.promo_price, pr.price) as price into v_product
    from public.products pr
    left join public.todays_promos() tp on tp.product_id = pr.id
    where pr.id = (v_item ->> 'product_id')::bigint;
    if not found then
      raise exception 'product_unavailable: %', v_item ->> 'product_id';
    end if;
    if not v_product.is_available then
      raise exception 'out_of_stock: %', v_product.name;
    end if;

    -- Racikan: aplikasi hanya mengirim kunci pilihan. Harga dan labelnya diambil dari menu_options.
    v_options := array(select jsonb_array_elements_text(coalesce(v_item -> 'options', '[]'::jsonb)));
    if (select count(*) from public.menu_options mo where mo.key = any (v_options) and mo.is_active) <> cardinality(v_options) then
      raise exception 'option_unavailable';
    end if;
    if exists (select 1 from public.menu_options mo
               where mo.key = any (v_options) and mo.group_key <> 'tambahan'
               group by mo.group_key having count(*) > 1) then
      raise exception 'invalid_options';
    end if;
    select v_product.price + coalesce(sum(mo.price), 0) into v_price
    from public.menu_options mo where mo.key = any (v_options);
    -- Untuk barista: hanya yang berbeda dari standar.
    select coalesce(jsonb_object_agg(g.group_label, g.labels), '{}'::jsonb) into v_custom
    from (select mo.group_label, string_agg(mo.label, ', ' order by mo.sort) as labels
          from public.menu_options mo
          where mo.key = any (v_options) and not mo.is_default
          group by mo.group_label) g;
    v_item_note := nullif(left(trim(coalesce(v_item ->> 'note', '')), 100), '');
    if v_item_note is not null then
      v_custom := v_custom || jsonb_build_object('Catatan', v_item_note);
    end if;

    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity, customization, options)
    values (v_order.id, v_product.id, v_product.name, v_price, v_qty, v_custom, v_options);
    v_total := v_total + v_price * v_qty;
    if v_product.category not in ('makanan', 'merch') then
      v_max_drink := greatest(v_max_drink, v_price);
    end if;
    v_summary := v_summary || (v_qty || 'x ' || v_product.name);
  end loop;

  -- Potongan: satu voucher ATAU satu kode promo. Besarnya selalu dihitung di sini.
  if nullif(p_extra ->> 'voucher_id', '') is not null then
    select * into v_voucher from public.vouchers
    where id = (p_extra ->> 'voucher_id')::uuid and user_id = v_uid for update;
    if not found or v_voucher.used_at is not null or v_voucher.gift_code is not null or v_voucher.expires_at <= now() then
      raise exception 'voucher_invalid';
    end if;
    v_discount := public.discount_amount(v_voucher.kind, v_voucher.value, v_voucher.max_discount, v_voucher.min_total, v_total, v_max_drink);
    if v_discount <= 0 then
      raise exception 'voucher_min_total';
    end if;
    v_label := v_voucher.title;
    update public.vouchers set used_at = now(), used_order_id = v_order.id where id = v_voucher.id;
  elsif v_code is not null then
    perform 1 from public.promo_codes where code = v_code for update;
    v_promo := public.check_promo_code(v_code);
    v_discount := public.discount_amount(v_promo.kind, v_promo.value, v_promo.max_discount, v_promo.min_total, v_total, v_max_drink);
    if v_discount <= 0 then
      raise exception 'voucher_min_total';
    end if;
    v_label := 'Kode ' || v_code;
    insert into public.promo_redemptions (code, user_id, order_id) values (v_code, v_uid, v_order.id);
  end if;
  if v_order.tumbler then
    v_tumbler := least(2000, v_total - v_discount);
  end if;

  update public.orders
  set subtotal = v_total, discount = v_discount + v_tumbler, discount_label = v_label,
      total = v_total - v_discount - v_tumbler, summary = array_to_string(v_summary, ', ')
  where id = v_order.id
  returning * into v_order;

  insert into public.order_status_history (order_id, from_status, to_status, actor_id, actor_role, action, details)
  values (v_order.id, null, 'new', v_uid, 'customer', 'placed',
          jsonb_build_object('fulfillment', p_fulfillment, 'total', v_order.total));

  perform public.notify_customer(v_order);
  perform public.notify_branch_admins(v_order, 'admin_new_order',
    'Pesanan baru ' || v_order.code,
    v_order.summary || ' (' || replace(p_fulfillment::text, '_', '-')
      || coalesce(', meja ' || v_order.table_no, '')
      || coalesce(', ambil ' || to_char(v_pickup at time zone 'Asia/Jakarta', 'DD/MM HH24.MI'), '') || ')');

  return v_order;
end;
$$;

-- ---------- 7. Rekomendasi & ulasan --------------------------------------
create or replace function public.popular_products()
returns table (product_id bigint, sold integer)
language sql
stable
security definer
set search_path = ''
as $$
  select oi.product_id, sum(oi.quantity)::integer
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  join public.products p on p.id = oi.product_id and not p.is_hidden
  where o.created_at > now() - interval '30 days' and o.status not in ('rejected', 'cancelled')
  group by oi.product_id order by 2 desc, 1 limit 6;
$$;

create table if not exists public.reviews (
  order_item_id bigint primary key references public.order_items (id) on delete cascade,
  product_id bigint not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  tags text[] not null default '{}' check (cardinality(tags) <= 6),
  comment text check (char_length(comment) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists reviews_product_idx on public.reviews (product_id, created_at desc);
alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to authenticated;
drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.submit_review(p_order_item_id bigint, p_rating integer, p_tags text[] default '{}', p_comment text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_product bigint;
begin
  select oi.product_id into v_product
  from public.order_items oi join public.orders o on o.id = oi.order_id
  where oi.id = p_order_item_id and o.user_id = auth.uid() and o.status = 'completed' and oi.product_id is not null;
  if not found then raise exception 'review_not_allowed'; end if;
  insert into public.reviews (order_item_id, product_id, user_id, rating, tags, comment)
  values (p_order_item_id, v_product, auth.uid(), p_rating, coalesce(p_tags, '{}'), nullif(left(trim(coalesce(p_comment, '')), 200), ''))
  on conflict (order_item_id) do update set rating = excluded.rating, tags = excluded.tags, comment = excluded.comment;
end;
$$;

create or replace function public.product_ratings()
returns table (product_id bigint, average numeric, total integer)
language sql stable security definer set search_path = ''
as $$
  select r.product_id, round(avg(r.rating), 1), count(*)::integer from public.reviews r group by r.product_id;
$$;

-- Nama penulis hanya nickname.
create or replace function public.product_reviews(p_product_id bigint)
returns table (rating integer, tags text[], comment text, author text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.rating, r.tags, r.comment, coalesce(nullif(p.nickname, ''), 'Pelanggan'), r.created_at
  from public.reviews r left join public.profiles p on p.id = r.user_id
  where r.product_id = p_product_id order by r.created_at desc limit 20;
$$;

-- ---------- 8. Reservasi & bantuan ---------------------------------------
create table if not exists public.reservations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  name text not null,
  starts_at timestamptz not null,
  pax integer not null check (pax between 1 and 50),
  purpose text not null check (purpose in ('nongkrong', 'wfc', 'acara')),
  note text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  admin_note text,
  created_at timestamptz not null default now()
);
create table if not exists public.complaints (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  order_id bigint references public.orders (id) on delete set null,
  category text not null check (category in ('salah', 'tumpah', 'lama', 'aplikasi', 'lainnya')),
  message text not null check (char_length(message) between 5 and 500),
  reply text,
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);
alter table public.reservations enable row level security;
alter table public.complaints enable row level security;
revoke all on public.reservations, public.complaints from anon, authenticated;
grant select on public.reservations, public.complaints to authenticated;
drop policy if exists reservations_read on public.reservations;
create policy reservations_read on public.reservations for select to authenticated
  using (user_id = auth.uid() or public.admin_has_branch(branch_id));
drop policy if exists complaints_read on public.complaints;
create policy complaints_read on public.complaints for select to authenticated
  using (user_id = auth.uid() or public.admin_has_branch(branch_id));

create or replace function public.create_reservation(p_branch_id uuid, p_starts_at timestamptz, p_pax integer, p_purpose text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_name text;
  v_info public.cafe_info;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_starts_at < now() + interval '1 hour' or p_starts_at > now() + interval '30 days' then raise exception 'reservation_time'; end if;
  select * into v_info from public.cafe_info where branch_id = p_branch_id;
  if found and public.cafe_closes_at(v_info.hours, p_starts_at) is null then raise exception 'schedule_closed'; end if;
  if (select count(*) from public.reservations where user_id = auth.uid() and status = 'pending') >= 3 then raise exception 'reservation_limit'; end if;
  select coalesce(nullif(nickname, ''), nullif(full_name, ''), 'Pelanggan') into v_name from public.profiles where id = auth.uid();
  insert into public.reservations (user_id, branch_id, name, starts_at, pax, purpose, note)
  values (auth.uid(), p_branch_id, coalesce(v_name, 'Pelanggan'), p_starts_at, p_pax, p_purpose, nullif(left(trim(coalesce(p_note, '')), 200), ''))
  returning id into v_id;
  perform public.notify_admins(p_branch_id, 'admin_reservation', 'Reservasi baru',
    coalesce(v_name, 'Pelanggan') || ', ' || p_pax || ' orang, ' || to_char(p_starts_at at time zone 'Asia/Jakarta', 'DD/MM HH24.MI'), '/admin/kafe', 'reservasi:' || v_id);
end;
$$;

create or replace function public.cancel_reservation(p_id bigint)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.reservations set status = 'cancelled'
  where id = p_id and user_id = auth.uid() and status in ('pending', 'confirmed');
  if not found then raise exception 'reservation_closed'; end if;
end;
$$;

create or replace function public.admin_decide_reservation(p_id bigint, p_accept boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_row public.reservations;
begin
  select * into v_row from public.reservations where id = p_id for update;
  if not found or not public.admin_has_branch(v_row.branch_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_row.status <> 'pending' then raise exception 'reservation_closed'; end if;
  update public.reservations set status = case when p_accept then 'confirmed' else 'rejected' end,
    admin_note = nullif(left(trim(coalesce(p_note, '')), 200), '') where id = p_id;
  perform public.notify_user(v_row.user_id, 'reservation',
    case when p_accept then 'Reservasi dikonfirmasi' else 'Reservasi belum bisa' end,
    to_char(v_row.starts_at at time zone 'Asia/Jakarta', 'DD/MM HH24.MI') || ', ' || v_row.pax || ' orang.' || coalesce(' ' || nullif(trim(p_note), ''), ''),
    '/reservasi', 'reservasi:' || p_id || ':hasil');
end;
$$;

create or replace function public.submit_complaint(p_branch_id uuid, p_category text, p_message text, p_order_code text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_order bigint;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if nullif(trim(coalesce(p_order_code, '')), '') is not null then
    select id into v_order from public.orders where code = upper(trim(p_order_code)) and user_id = auth.uid();
    if not found then raise exception 'order_not_found'; end if;
  end if;
  if (select count(*) from public.complaints where user_id = auth.uid() and status = 'open') >= 5 then raise exception 'complaint_limit'; end if;
  insert into public.complaints (user_id, branch_id, order_id, category, message)
  values (auth.uid(), p_branch_id, v_order, p_category, trim(p_message)) returning id into v_id;
  perform public.notify_admins(p_branch_id, 'admin_complaint', 'Laporan pelanggan', left(trim(p_message), 100), '/admin/kafe', 'laporan:' || v_id);
end;
$$;

create or replace function public.admin_reply_complaint(p_id bigint, p_reply text, p_voucher boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_row public.complaints;
begin
  select * into v_row from public.complaints where id = p_id for update;
  if not found or not public.admin_has_branch(v_row.branch_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_row.status <> 'open' then raise exception 'complaint_closed'; end if;
  if char_length(trim(coalesce(p_reply, ''))) < 3 then raise exception 'reply_required'; end if;
  update public.complaints set status = 'resolved', reply = left(trim(p_reply), 300) where id = p_id;
  perform public.notify_user(v_row.user_id, 'complaint', 'Laporanmu sudah dibalas', left(trim(p_reply), 140), '/bantuan', 'laporan:' || p_id || ':balasan');
  if p_voucher then
    perform public.issue_voucher(v_row.user_id, 'Permintaan maaf kami', 'free_drink', 0, 35000, 0, 30, 'laporan:' || p_id);
  end if;
end;
$$;

-- ---------- 9. Hapus akun -------------------------------------------------
-- Audit tetap tidak bisa diubah, kecuali identitas pelaku yang dikosongkan saat akunnya dihapus.
create or replace function public.block_audit_changes()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.actor_id is null and old.actor_id is not null
     and to_jsonb(new) - 'actor_id' = to_jsonb(old) - 'actor_id' then
    return new;
  end if;
  raise exception 'audit_immutable: riwayat status tidak boleh diubah atau dihapus';
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if public.is_admin() then raise exception 'admin_cannot_delete'; end if;
  if exists (select 1 from public.orders where user_id = v_uid and status not in ('completed', 'rejected', 'cancelled')) then
    raise exception 'active_orders';
  end if;
  -- Catatan penjualan kafe tetap ada, tanpa data pribadi.
  update public.order_items oi set customization = oi.customization - 'Catatan'
  from public.orders o where o.id = oi.order_id and o.user_id = v_uid;
  update public.orders set user_id = null, customer_name = 'Akun dihapus', delivery_address = null, note = null where user_id = v_uid;
  delete from auth.users where id = v_uid;
end;
$$;

-- ---------- 10. Izin fungsi ------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'place_order', 'admin_save_product', 'admin_set_product_flags', 'cafe_closes_at', 'cafe_status', 'notify_user', 'notify_admins',
      'admin_broadcast', 'discount_amount', 'check_promo_code', 'issue_voucher', 'on_order_closed', 'my_loyalty', 'apply_referral',
      'gift_voucher', 'claim_voucher', 'popular_products', 'submit_review', 'product_ratings', 'product_reviews', 'create_reservation',
      'cancel_reservation', 'admin_decide_reservation', 'submit_complaint', 'admin_reply_complaint', 'delete_my_account', 'send_push_for_notification')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    -- Fungsi internal (notifikasi, voucher, trigger) tidak dibuka sama sekali.
    if f.proname not in ('notify_user', 'notify_admins', 'issue_voucher', 'on_order_closed', 'send_push_for_notification', 'discount_amount', 'cafe_closes_at') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    if f.proname in ('cafe_status', 'popular_products', 'product_ratings', 'product_reviews') then
      execute format('grant execute on function %s to anon', f.sig);
    end if;
  end loop;
end $$;

commit;

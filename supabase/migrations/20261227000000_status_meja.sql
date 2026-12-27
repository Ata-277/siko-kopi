-- Status meja dan reservasi per meja.
-- Jalankan sekali di Supabase SQL Editor, setelah semua migrasi sebelumnya. Aman kalau terjalankan dua kali.
begin;

-- ---------- 1. Daftar meja ----------------------------------------------
-- Kodenya sama dengan isi QR (MEJA-K01) dan denah 3D. Kolom state mentah; yang berlaku dihitung table_state().
create table if not exists public.cafe_tables (
  branch_id uuid not null references public.branches (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{1,8}$'),
  seats integer not null check (seats between 1 and 50),
  floor integer not null default 1,
  -- room = hanya lewat reservasi, tidak punya QR.
  is_room boolean not null default false,
  sort integer not null default 0,
  state text not null default 'free' check (state in ('free', 'held', 'used', 'dirty')),
  held_by uuid references auth.users (id) on delete set null,
  held_until timestamptz,
  since timestamptz not null default now(),
  primary key (branch_id, code)
);
-- Isinya memuat siapa yang duduk di mana, jadi hanya dibaca lewat fungsi di bawah.
alter table public.cafe_tables enable row level security;
revoke all on public.cafe_tables from anon, authenticated;

insert into public.cafe_tables (branch_id, code, seats, floor, is_room, sort)
select b.id, t.code, t.seats, t.floor, t.is_room, t.sort
from public.branches b
cross join (values
  ('K01', 4, 1, false, 1), ('M01', 2, 1, false, 2), ('M02', 2, 1, false, 3), ('M03', 2, 1, false, 4),
  ('OUT01', 2, 1, false, 5), ('OUT02', 2, 1, false, 6), ('OUT03', 2, 1, false, 7), ('OUT04', 2, 1, false, 8),
  ('M05', 1, 2, false, 9), ('M06', 1, 2, false, 10), ('OUT05', 2, 2, false, 11), ('OUT06', 2, 2, false, 12),
  ('MEETING', 8, 2, true, 13)
) as t (code, seats, floor, is_room, sort)
on conflict (branch_id, code) do nothing;

-- ---------- 2. Reservasi menunjuk meja ----------------------------------
-- null = mejanya dipilihkan kafe.
alter table public.reservations add column if not exists table_code text;
create index if not exists reservations_table_idx on public.reservations (branch_id, table_code, starts_at)
  where table_code is not null and status in ('pending', 'confirmed');

-- ---------- 3. Aturan ----------------------------------------------------
-- Ditahan 15 menit lalu lepas sendiri. Yang lupa dikosongkan semalaman dianggap kosong setelah 12 jam.
create or replace function public.table_state(p public.cafe_tables)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p.state = 'held' and p.held_until <= now() then 'free'
    when p.state in ('used', 'dirty') and p.since < now() - interval '12 hours' then 'free'
    else p.state end;
$$;

-- Meja dijaga untuk pemesannya dari 30 menit sebelum sampai 30 menit sesudah jamnya. Tidak datang = lepas.
create or replace function public.table_reserved(p_branch uuid, p_code text, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.reservations r
    where r.branch_id = p_branch and r.table_code = p_code and r.status = 'confirmed'
      and r.user_id is distinct from p_user
      and r.starts_at between now() - interval '30 minutes' and now() + interval '30 minutes');
$$;

-- Satu-satunya jalan pelanggan mendapat meja. Barisnya dikunci: dua orang bersamaan, hanya satu yang dapat.
create or replace function public.take_table(p_branch uuid, p_code text, p_user uuid, p_use boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v public.cafe_tables;
  v_state text;
begin
  select * into v from public.cafe_tables where branch_id = p_branch and code = v_code and not is_room for update;
  if not found then raise exception 'table_unknown'; end if;
  v_state := public.table_state(v);
  if v_state = 'dirty' then raise exception 'table_dirty'; end if;
  if v_state <> 'free' and v.held_by is distinct from p_user then raise exception 'table_taken'; end if;
  if v_state = 'free' and public.table_reserved(p_branch, v_code, p_user) then raise exception 'table_reserved'; end if;

  if v_state <> 'used' then
    update public.cafe_tables
    set state = case when p_use then 'used' else 'held' end, held_by = p_user, since = now(),
        held_until = case when p_use then null else now() + interval '15 minutes' end
    where branch_id = p_branch and code = v_code;
  end if;
  -- Pindah meja sebelum memesan: meja yang tadi ditahan langsung lepas.
  update public.cafe_tables set state = 'free', held_by = null, held_until = null, since = now()
  where held_by = p_user and state = 'held' and (branch_id, code) <> (p_branch, v_code);
  return v_code;
end;
$$;

-- ---------- 4. Pelanggan -------------------------------------------------
create or replace function public.claim_table(p_branch_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  return public.take_table(p_branch_id, p_code, auth.uid(), false);
end;
$$;

-- Selesai duduk. Belum sempat memesan = langsung kosong, sudah memesan = dibersihkan dulu.
create or replace function public.leave_table(p_branch_id uuid, p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v public.cafe_tables;
begin
  select * into v from public.cafe_tables where branch_id = p_branch_id and code = p_code and held_by = auth.uid() for update;
  if not found or v.state not in ('held', 'used') then return; end if;
  if exists (select 1 from public.orders o where o.user_id = auth.uid() and o.branch_id = p_branch_id and o.table_no = p_code
             and o.created_at >= v.since and o.status not in ('completed', 'rejected', 'cancelled')) then
    raise exception 'table_has_order';
  end if;
  update public.cafe_tables
  set state = case when v.state = 'used' then 'dirty' else 'free' end, held_by = null, held_until = null, since = now()
  where branch_id = p_branch_id and code = p_code;
  if v.state = 'used' then
    perform public.notify_admins(p_branch_id, 'admin_table', 'Meja ' || p_code || ' perlu dibersihkan',
      'Pelanggannya sudah selesai. Kosongkan setelah dibersihkan.', '/admin/meja', 'meja:' || p_code || ':' || extract(epoch from now())::bigint);
  end if;
end;
$$;

-- Tanpa nama siapa pun. next_at = reservasi orang lain yang paling dekat dalam 3 jam.
create or replace function public.table_status(p_branch_id uuid)
returns table (code text, seats integer, is_room boolean, state text, mine boolean, next_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select t.code, t.seats, t.is_room,
    case when s.state = 'free' and public.table_reserved(p_branch_id, t.code, auth.uid()) then 'reserved' else s.state end,
    s.state in ('held', 'used') and t.held_by is not null and t.held_by = auth.uid(),
    (select min(r.starts_at) from public.reservations r
     where r.branch_id = p_branch_id and r.table_code = t.code and r.status = 'confirmed' and r.user_id is distinct from auth.uid()
       and r.starts_at between now() - interval '30 minutes' and now() + interval '3 hours')
  from public.cafe_tables t cross join lateral (select public.table_state(t) as state) s
  where t.branch_id = p_branch_id
  order by t.sort;
$$;

-- ---------- 5. Pesanan mengikat meja -------------------------------------
-- Lewat trigger, jadi berlaku untuk pesanan biasa dan patungan. Gagal dapat meja = pesanannya batal seluruhnya.
create or replace function public.order_takes_table()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.cafe_tables where branch_id = new.branch_id) then
    new.table_no := public.take_table(new.branch_id, new.table_no, new.user_id, true);
  end if;
  return new;
end;
$$;
drop trigger if exists order_takes_table on public.orders;
create trigger order_takes_table before insert on public.orders
  for each row when (new.table_no is not null and new.user_id is not null) execute function public.order_takes_table();

-- Satu-satunya pesanan di meja itu batal: mejanya belum sempat dipakai, langsung kosong lagi.
create or replace function public.order_frees_table()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cafe_tables t set state = 'free', held_by = null, held_until = null, since = now()
  where t.branch_id = new.branch_id and t.code = new.table_no and t.state = 'used' and t.held_by = new.user_id and t.since <= new.created_at
    and not exists (select 1 from public.orders o where o.id <> new.id and o.branch_id = new.branch_id and o.user_id = new.user_id
                    and o.table_no = new.table_no and o.created_at >= t.since and o.status not in ('rejected', 'cancelled'));
  return null;
end;
$$;
drop trigger if exists order_frees_table on public.orders;
create trigger order_frees_table after update of status on public.orders
  for each row when (new.table_no is not null and new.status in ('rejected', 'cancelled') and old.status is distinct from new.status)
  execute function public.order_frees_table();

-- ---------- 6. Staff dan owner -------------------------------------------
create or replace function public.admin_tables(p_branch_id uuid)
returns table (code text, seats integer, floor integer, is_room boolean, state text, who text, since timestamptz, held_until timestamptz,
               active_orders text[], next_at timestamptz, next_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.admin_has_branch(p_branch_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select t.code, t.seats, t.floor, t.is_room,
    case when s.state = 'free' and public.table_reserved(p_branch_id, t.code, null) then 'reserved' else s.state end,
    case when s.state in ('held', 'used') then coalesce(nullif(p.nickname, ''), nullif(p.full_name, '')) end,
    t.since, t.held_until,
    array(select o.code from public.orders o where o.branch_id = p_branch_id and o.table_no = t.code
          and o.status not in ('completed', 'rejected', 'cancelled') and o.created_at > now() - interval '12 hours' order by o.id),
    n.starts_at, n.name
  from public.cafe_tables t
  cross join lateral (select public.table_state(t) as state) s
  left join public.profiles p on p.id = t.held_by
  left join lateral (select r.starts_at, r.name from public.reservations r
    where r.branch_id = p_branch_id and r.table_code = t.code and r.status = 'confirmed'
      and r.starts_at between now() - interval '30 minutes' and now() + interval '24 hours'
    order by r.starts_at limit 1) n on true
  where t.branch_id = p_branch_id
  order by t.sort;
end;
$$;

-- free = bisa di-scan lagi, used = tamu tanpa aplikasi, dirty = menunggu dibersihkan.
create or replace function public.admin_set_table(p_branch_id uuid, p_code text, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.admin_has_branch(p_branch_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_state is null or p_state not in ('free', 'used', 'dirty') then raise exception 'invalid_state'; end if;
  update public.cafe_tables set state = p_state, held_by = null, held_until = null, since = now()
  where branch_id = p_branch_id and code = p_code;
  if not found then raise exception 'table_unknown'; end if;
end;
$$;

-- ---------- 7. Reservasi per meja ----------------------------------------
-- Satu reservasi berlaku 2 jam. Yang masih menunggu jawaban juga memegang jamnya.
create or replace function public.table_booked(p_branch uuid, p_code text, p_starts_at timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.reservations r
    where r.branch_id = p_branch and r.table_code = p_code and r.status in ('pending', 'confirmed')
      and r.starts_at > p_starts_at - interval '2 hours' and r.starts_at < p_starts_at + interval '2 hours');
$$;

create or replace function public.reservation_tables(p_branch_id uuid, p_starts_at timestamptz)
returns table (code text, seats integer, is_room boolean, available boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select t.code, t.seats, t.is_room, not public.table_booked(p_branch_id, t.code, p_starts_at)
  from public.cafe_tables t where t.branch_id = p_branch_id order by t.sort;
$$;

-- Versi lama tanpa meja diganti. Aplikasi lama tetap bisa memanggilnya, karena p_table boleh tidak diisi.
drop function if exists public.create_reservation(uuid, timestamptz, integer, text, text);
create or replace function public.create_reservation(p_branch_id uuid, p_starts_at timestamptz, p_pax integer, p_purpose text, p_note text default null, p_table text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
  v_name text;
  v_info public.cafe_info;
  v_table public.cafe_tables;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_starts_at < now() + interval '1 hour' or p_starts_at > now() + interval '30 days' then raise exception 'reservation_time'; end if;
  select * into v_info from public.cafe_info where branch_id = p_branch_id;
  if found and public.cafe_closes_at(v_info.hours, p_starts_at) is null then raise exception 'schedule_closed'; end if;
  if (select count(*) from public.reservations where user_id = auth.uid() and status = 'pending') >= 3 then raise exception 'reservation_limit'; end if;
  if p_table is not null then
    -- Barisnya dikunci: dua orang memesan meja dan jam yang sama, hanya satu yang masuk.
    select * into v_table from public.cafe_tables where branch_id = p_branch_id and code = p_table for update;
    if not found then raise exception 'table_unknown'; end if;
    if p_pax > v_table.seats then raise exception 'table_too_small'; end if;
    if public.table_booked(p_branch_id, p_table, p_starts_at) then raise exception 'table_booked'; end if;
  end if;
  select coalesce(nullif(nickname, ''), nullif(full_name, ''), 'Pelanggan') into v_name from public.profiles where id = auth.uid();
  insert into public.reservations (user_id, branch_id, name, starts_at, pax, purpose, note, table_code)
  values (auth.uid(), p_branch_id, coalesce(v_name, 'Pelanggan'), p_starts_at, p_pax, p_purpose, nullif(left(trim(coalesce(p_note, '')), 200), ''), p_table)
  returning id into v_id;
  perform public.notify_admins(p_branch_id, 'admin_reservation', 'Reservasi baru',
    coalesce(v_name, 'Pelanggan') || ', ' || p_pax || ' orang, ' || to_char(p_starts_at at time zone 'Asia/Jakarta', 'DD/MM HH24.MI')
      || case when p_table = 'MEETING' then ', meeting room' when p_table is not null then ', meja ' || p_table else '' end,
    '/admin/kafe', 'reservasi:' || v_id);
end;
$$;

-- ---------- 8. Izin --------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'table_state', 'table_reserved', 'take_table', 'claim_table', 'leave_table', 'table_status', 'order_takes_table', 'order_frees_table',
      'admin_tables', 'admin_set_table', 'table_booked', 'reservation_tables', 'create_reservation')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('claim_table', 'leave_table', 'table_status', 'admin_tables', 'admin_set_table', 'reservation_tables', 'create_reservation') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    -- Tamu boleh melihat meja mana yang kosong.
    if f.proname = 'table_status' then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';

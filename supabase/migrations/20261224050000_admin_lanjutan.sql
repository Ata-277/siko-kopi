-- =====================================================================
-- Siko Kopi: owner & staff, kuota stok, shift kasir, audit log.
-- Jalankan SETELAH 20261224030000_kafe_lengkap.sql. Aman dijalankan ulang.
-- Admin yang sudah ada otomatis menjadi owner.
-- =====================================================================
begin;

-- ---------- 1. Owner & staff ----------------------------------------------
alter table public.profiles add column if not exists is_staff boolean not null default false;
alter table public.orders add column if not exists tip integer not null default 0;

create or replace function public.is_owner()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and not p.is_staff);
$$;
create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin' and p.is_staff);
$$;

-- Staff hanya boleh mengubah kolom yang disebut di argumen trigger (dipisah koma). Sisanya khusus owner.
create or replace function public.guard_owner_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_allowed text[] := string_to_array(coalesce(tg_argv[0], ''), ',');
begin
  if public.is_staff() then
    if tg_op <> 'UPDATE' or to_jsonb(new) - v_allowed is distinct from to_jsonb(old) - v_allowed then
      raise exception 'owner_only' using errcode = '42501';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

-- Staff tidak bisa menghitung omzet lama: pesanan yang sudah selesai hanya terlihat 2 hari.
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated
  using (user_id = auth.uid() or (public.admin_has_branch(branch_id)
         and ((select public.is_owner()) or created_at > now() - interval '2 days' or status not in ('completed', 'rejected', 'cancelled'))));

-- ---------- 2. Audit log (hanya bertambah) ---------------------------------
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_name text not null,
  action text not null,
  target text not null,
  before jsonb,
  after jsonb,
  reason text
);
create index if not exists audit_log_time_idx on public.audit_log (created_at desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
drop policy if exists audit_read_owner on public.audit_log;
create policy audit_read_owner on public.audit_log for select to authenticated using (public.is_owner());

create or replace function public.block_audit_log_changes()
returns trigger language plpgsql as $$
begin
  raise exception 'audit_immutable: catatan audit tidak boleh diubah atau dihapus';
end;
$$;
drop trigger if exists audit_log_immutable on public.audit_log;
create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function public.block_audit_log_changes();

create or replace function public.write_audit(p_action text, p_target text, p_before jsonb, p_after jsonb, p_reason text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (actor_id, actor_name, action, target, before, after, reason)
  select auth.uid(), coalesce((select coalesce(nullif(p.nickname, ''), nullif(p.full_name, '')) from public.profiles p where p.id = auth.uid()), 'Admin'),
         p_action, p_target, p_before, p_after, p_reason;
$$;

-- Mencatat kolom yang berubah saja. Kuota stok tidak dicatat karena berkurang di setiap pesanan.
create or replace function public.log_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  v_new jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  v_skip text[] := array['stock_left', 'created_at', 'updated_at', 'created_by'];
  v_before jsonb;
  v_after jsonb;
begin
  -- Perubahan lewat SQL Editor tidak punya pengguna aplikasi.
  if auth.uid() is null then return null; end if;
  select jsonb_object_agg(e.key, e.value) into v_before from jsonb_each(v_old - v_skip) e where v_new -> e.key is distinct from e.value;
  select jsonb_object_agg(e.key, e.value) into v_after from jsonb_each(v_new - v_skip) e
  where v_old -> e.key is distinct from e.value and not (tg_op = 'INSERT' and e.value in ('null'::jsonb, '[]'::jsonb));
  if v_before is null and v_after is null then return null; end if;
  perform public.write_audit(tg_argv[0] || case tg_op when 'INSERT' then '_added' when 'DELETE' then '_deleted' else '_changed' end,
    coalesce(v_new ->> tg_argv[1], v_old ->> tg_argv[1], tg_argv[0]), v_before, v_after);
  return null;
end;
$$;

create or replace function public.log_order_stopped()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.write_audit('order_' || new.to_status, (select o.code from public.orders o where o.id = new.order_id),
    jsonb_build_object('status', new.from_status), jsonb_build_object('status', new.to_status), new.details ->> 'reason');
  return null;
end;
$$;
drop trigger if exists history_log_stopped on public.order_status_history;
create trigger history_log_stopped after insert on public.order_status_history
  for each row when (new.actor_role = 'admin' and new.to_status in ('rejected', 'cancelled')) execute function public.log_order_stopped();

-- ---------- 3. Kuota stok ---------------------------------------------------
-- null = tidak dibatasi. Berkurang tiap pesanan, kembali kalau pesanan batal.
alter table public.products add column if not exists stock_left integer check (stock_left between 0 and 9999);

create or replace function public.take_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.products set stock_left = stock_left - new.quantity
  where id = new.product_id and stock_left is not null and stock_left >= new.quantity;
  if not found and exists (select 1 from public.products where id = new.product_id and stock_left is not null) then
    raise exception 'out_of_stock: %', new.product_name;
  end if;
  return new;
end;
$$;
drop trigger if exists order_items_take_stock on public.order_items;
create trigger order_items_take_stock before insert on public.order_items
  for each row execute function public.take_stock();

create or replace function public.return_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.products p set stock_left = least(p.stock_left + i.qty, 9999)
  from (select oi.product_id, sum(oi.quantity)::integer as qty from public.order_items oi where oi.order_id = new.id group by oi.product_id) i
  where p.id = i.product_id and p.stock_left is not null;
  return null;
end;
$$;
drop trigger if exists orders_return_stock on public.orders;
create trigger orders_return_stock after update of status on public.orders
  for each row when (new.status in ('rejected', 'cancelled') and old.status not in ('rejected', 'cancelled')) execute function public.return_stock();

create or replace function public.admin_set_stock(p_id bigint, p_left integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  update public.products set stock_left = p_left where id = p_id;
  if not found then raise exception 'product_not_found'; end if;
end;
$$;

-- Satu pilihan racikan dimatikan = hilang dari semua minuman.
create or replace function public.admin_set_option(p_key text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  update public.menu_options set is_active = p_active where key = p_key;
  if not found then raise exception 'option_unavailable'; end if;
end;
$$;

-- ---------- 4. Pagar & catatan di tabel yang sudah ada --------------------
do $$
declare t record;
begin
  for t in select * from (values
    ('products', 'is_available,stock_left', 'menu', 'name'),
    ('menu_options', 'is_active', 'racikan', 'label'),
    ('cafe_info', 'is_paused,delivery_paused', 'kafe', 'branch_id'),
    ('promo_codes', '', 'promo', 'code'),
    ('announcements', '', null, null),
    ('cafe_events', '', null, null)) as x(tbl, allowed, topic, label)
  loop
    execute format('drop trigger if exists %I on public.%I', t.tbl || '_guard', t.tbl);
    execute format('create trigger %I before insert or update or delete on public.%I for each row execute function public.guard_owner_only(%L)', t.tbl || '_guard', t.tbl, t.allowed);
    if t.topic is not null then
      execute format('drop trigger if exists %I on public.%I', t.tbl || '_log', t.tbl);
      execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.log_change(%L, %L)', t.tbl || '_log', t.tbl, t.topic, t.label);
    end if;
  end loop;
end $$;

-- Voucher permintaan maaf bernilai uang: hanya owner, dan selalu tercatat.
create or replace function public.guard_apology_voucher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_staff() then raise exception 'owner_only' using errcode = '42501'; end if;
  perform public.write_audit('voucher_given', coalesce((select coalesce(nullif(p.nickname, ''), p.full_name) from public.profiles p where p.id = new.user_id), 'Pelanggan'),
    null, jsonb_build_object('title', new.title, 'max_discount', new.max_discount), null);
  return new;
end;
$$;
drop trigger if exists vouchers_guard_apology on public.vouchers;
create trigger vouchers_guard_apology before insert on public.vouchers
  for each row when (new.dedupe_key like 'laporan:%') execute function public.guard_apology_voucher();

create or replace function public.admin_broadcast(p_title text, p_body text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_count integer;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if not public.is_owner() then raise exception 'owner_only' using errcode = '42501'; end if;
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

-- ---------- 5. Akun staff ---------------------------------------------------
create or replace function public.owner_list_staff()
returns table (id uuid, name text, email text, is_owner boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_owner() then raise exception 'owner_only' using errcode = '42501'; end if;
  return query
  select p.id, coalesce(nullif(p.nickname, ''), nullif(p.full_name, ''), 'Admin'), u.email::text, not p.is_staff
  from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'admin' order by p.is_staff, 2;
end;
$$;

-- Akunnya harus sudah terdaftar di aplikasi. Kata sandi tidak pernah lewat owner.
create or replace function public.owner_set_staff(p_email text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_profile public.profiles;
begin
  if not public.is_owner() then raise exception 'owner_only' using errcode = '42501'; end if;
  select u.id into v_id from auth.users u where lower(u.email) = lower(trim(p_email));
  if not found then raise exception 'staff_not_found'; end if;
  select * into v_profile from public.profiles where id = v_id for update;
  if v_profile.role = 'admin' and not v_profile.is_staff then raise exception 'staff_is_owner'; end if;
  if p_on then
    update public.profiles set role = 'admin', is_staff = true where id = v_id;
    insert into public.admin_branches (admin_id, branch_id)
    select v_id, ab.branch_id from public.admin_branches ab where ab.admin_id = auth.uid() on conflict do nothing;
  else
    delete from public.admin_branches where admin_id = v_id;
    update public.profiles set role = 'customer', is_staff = false where id = v_id;
  end if;
  perform public.write_audit(case when p_on then 'staff_added' else 'staff_removed' end, lower(trim(p_email)), null, null);
end;
$$;

-- ---------- 6. Shift kasir ---------------------------------------------------
create table if not exists public.shifts (
  id bigint generated always as identity primary key,
  branch_id uuid not null references public.branches (id),
  opened_by uuid references auth.users (id) on delete set null,
  opened_name text not null,
  opened_at timestamptz not null default now(),
  opening_cash integer not null check (opening_cash between 0 and 100000000),
  closed_name text,
  closed_at timestamptz,
  closing_cash integer check (closing_cash between 0 and 100000000),
  non_cash integer check (non_cash >= 0),
  sales integer,
  discounts integer,
  tips integer,
  expected_cash integer,
  done_count integer,
  stopped_count integer,
  note text
);
create unique index if not exists shifts_one_open on public.shifts (branch_id) where closed_at is null;
alter table public.shifts enable row level security;
revoke all on public.shifts from anon, authenticated;
grant select on public.shifts to authenticated;
drop policy if exists shifts_read_owner on public.shifts;
create policy shifts_read_owner on public.shifts for select to authenticated using (public.is_owner() and public.admin_has_branch(branch_id));

-- Yang boleh dilihat staff: hanya shift yang sedang berjalan, tanpa angka penjualan.
create or replace function public.my_shift(p_branch_id uuid)
returns table (id bigint, opened_name text, opened_at timestamptz, opening_cash integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.admin_has_branch(p_branch_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select s.id, s.opened_name, s.opened_at, s.opening_cash from public.shifts s where s.branch_id = p_branch_id and s.closed_at is null;
end;
$$;

create or replace function public.open_shift(p_branch_id uuid, p_cash integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.admin_has_branch(p_branch_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.shifts (branch_id, opened_by, opened_name, opening_cash)
  values (p_branch_id, auth.uid(), coalesce((select coalesce(nullif(nickname, ''), nullif(full_name, '')) from public.profiles where id = auth.uid()), 'Admin'), p_cash);
exception when unique_violation then
  raise exception 'shift_open';
end;
$$;

-- Uang yang seharusnya ada = modal + penjualan selesai selama shift - yang dibayar nontunai.
create or replace function public.close_shift(p_id bigint, p_closing integer, p_non_cash integer, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v record;
begin
  select * into v_shift from public.shifts where id = p_id for update;
  if not found or not public.admin_has_branch(v_shift.branch_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_shift.closed_at is not null then raise exception 'shift_closed'; end if;
  select coalesce(sum(o.total) filter (where h.to_status = 'completed'), 0)::integer as sales,
         coalesce(sum(o.discount) filter (where h.to_status = 'completed'), 0)::integer as discounts,
         coalesce(sum(o.tip) filter (where h.to_status = 'completed'), 0)::integer as tips,
         (count(*) filter (where h.to_status = 'completed'))::integer as done,
         (count(*) filter (where h.to_status <> 'completed'))::integer as stopped
  into v
  from public.order_status_history h join public.orders o on o.id = h.order_id
  where o.branch_id = v_shift.branch_id and h.to_status in ('completed', 'rejected', 'cancelled') and h.from_status is distinct from h.to_status
    and h.created_at >= v_shift.opened_at;
  if coalesce(p_non_cash, 0) > v.sales then raise exception 'non_cash_too_big'; end if;
  update public.shifts
  set closed_at = now(), closing_cash = p_closing, non_cash = coalesce(p_non_cash, 0),
      closed_name = coalesce((select coalesce(nullif(nickname, ''), nullif(full_name, '')) from public.profiles where id = auth.uid()), 'Admin'),
      sales = v.sales, discounts = v.discounts, tips = v.tips, done_count = v.done, stopped_count = v.stopped,
      expected_cash = v_shift.opening_cash + v.sales - coalesce(p_non_cash, 0),
      note = nullif(left(trim(coalesce(p_note, '')), 300), '')
  where id = p_id returning * into v_shift;
  perform public.write_audit('shift_closed', to_char(v_shift.opened_at at time zone 'Asia/Jakarta', 'DD/MM HH24.MI'),
    jsonb_build_object('expected_cash', v_shift.expected_cash), jsonb_build_object('closing_cash', v_shift.closing_cash), v_shift.note);
end;
$$;

-- ---------- 7. Izin fungsi ----------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'is_owner', 'is_staff', 'guard_owner_only', 'block_audit_log_changes', 'write_audit', 'log_change', 'log_order_stopped', 'take_stock', 'return_stock',
      'admin_set_stock', 'admin_set_option', 'guard_apology_voucher', 'admin_broadcast', 'owner_list_staff', 'owner_set_staff', 'my_shift', 'open_shift', 'close_shift')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('is_owner', 'admin_set_stock', 'admin_set_option', 'admin_broadcast', 'owner_list_staff', 'owner_set_staff', 'my_shift', 'open_shift', 'close_shift') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

commit;

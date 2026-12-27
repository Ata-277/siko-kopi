-- =====================================================================
-- Siko Kopi: tip barista, voucher ulang tahun, check-in harian,
-- foto ulasan & laporan, pesan patungan.
-- Jalankan SETELAH 20261224030000_kafe_lengkap.sql. Aman dijalankan ulang.
-- =====================================================================
begin;

-- ---------- 1. Tip & nama pemesan per item --------------------------------
-- total = subtotal - discount + tip. person = pemilik item pada pesanan patungan.
alter table public.orders add column if not exists tip integer not null default 0;
alter table public.order_items add column if not exists person text;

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
  v_tip integer := coalesce(nullif(p_extra ->> 'tip', '')::integer, 0);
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
  if v_tip not between 0 and 100000 then
    raise exception 'invalid_tip';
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

    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity, customization, options, person)
    values (v_order.id, v_product.id, v_product.name, v_price, v_qty, v_custom, v_options,
            nullif(left(trim(coalesce(v_item ->> 'person', '')), 15), ''));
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
      tip = v_tip, total = v_total - v_discount - v_tumbler + v_tip, summary = array_to_string(v_summary, ', ')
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

-- ---------- 2. Ulang tahun & check-in harian ------------------------------
-- Hanya bulan-tanggal ('MM-DD'). Tahun lahir sengaja tidak disimpan.
alter table public.profiles add column if not exists birthday text;
create table if not exists public.daily_checkins (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  streak integer not null,
  primary key (user_id, day)
);
alter table public.daily_checkins enable row level security;
revoke all on public.daily_checkins from anon, authenticated;

-- Sekali saja, supaya tanggalnya tidak digeser-geser untuk mengejar voucher.
create or replace function public.set_birthday(p_month integer, p_day integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_date date;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  begin
    v_date := make_date(2024, p_month, p_day);
  exception when others then
    raise exception 'birthday_invalid';
  end;
  if v_date is null then raise exception 'birthday_invalid'; end if;
  update public.profiles set birthday = to_char(v_date, 'MM-DD') where id = auth.uid() and birthday is null;
  if not found then raise exception 'birthday_locked'; end if;
end;
$$;

-- Dipanggil saat Beranda atau Hadiah dibuka. Voucher ulang tahun terbit pada hari H sampai 6 hari sesudahnya.
create or replace function public.my_daily()
returns table (birthday text, checked_in boolean, streak integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_birthday text;
  v_month date;
  v_date date;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select p.birthday into v_birthday from public.profiles p where p.id = v_uid;
  if v_birthday is not null then
    -- Tahun lalu ikut dicek: ulang tahun 30 Desember masih berlaku saat dibuka 2 Januari.
    for y in extract(year from v_today)::integer - 1 .. extract(year from v_today)::integer loop
      v_month := make_date(y, left(v_birthday, 2)::integer, 1);
      -- 29 Februari jatuh di 28 Februari pada tahun biasa.
      v_date := least(v_month + right(v_birthday, 2)::integer - 1, (v_month + interval '1 month')::date - 1);
      if v_today between v_date and v_date + 6 then
        perform public.issue_voucher(v_uid, 'Kado ulang tahun', 'free_drink', 0, 35000, 0, 14, 'ultah:' || v_uid || ':' || y);
      end if;
    end loop;
  end if;
  return query
  select v_birthday,
         exists (select 1 from public.daily_checkins c where c.user_id = v_uid and c.day = v_today),
         coalesce((select c.streak from public.daily_checkins c
                   where c.user_id = v_uid and c.day >= v_today - 1 order by c.day desc limit 1), 0);
end;
$$;

-- Tujuh hari berturut-turut = voucher. Dipanggil dua kali di hari yang sama tidak menambah apa pun.
create or replace function public.daily_check_in()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_streak integer;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into public.daily_checkins (user_id, day, streak)
  values (v_uid, v_today, 1 + coalesce((select c.streak from public.daily_checkins c where c.user_id = v_uid and c.day = v_today - 1), 0))
  on conflict (user_id, day) do nothing
  returning streak into v_streak;
  if found and v_streak % 7 = 0 then
    perform public.issue_voucher(v_uid, 'Bonus check-in 7 hari', 'amount', 5000, null, 20000, 14, 'checkin:' || v_uid || ':' || v_today);
  end if;
  return coalesce(v_streak, (select c.streak from public.daily_checkins c where c.user_id = v_uid and c.day = v_today));
end;
$$;

-- ---------- 3. Foto ulasan (publik) & foto laporan (privat) ---------------
alter table public.reviews add column if not exists photo text;
alter table public.complaints add column if not exists photo text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ulasan', 'ulasan', true, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
       ('laporan', 'laporan', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Tiap akun menulis di foldernya sendiri. Admin boleh melihat foto laporan dan menghapus foto yang tidak pantas.
drop policy if exists foto_insert on storage.objects;
create policy foto_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('ulasan', 'laporan') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists foto_read on storage.objects;
create policy foto_read on storage.objects for select to authenticated
  using (bucket_id in ('ulasan', 'laporan') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists foto_delete on storage.objects;
create policy foto_delete on storage.objects for delete to authenticated
  using (bucket_id in ('ulasan', 'laporan') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- Yang disimpan hanya path "<id akun>/<nama file>", bukan URL, jadi tidak bisa diarahkan ke situs lain.
create or replace function public.own_photo(p_path text)
returns text
language plpgsql
stable
set search_path = ''
as $$
begin
  if nullif(p_path, '') is null then return null; end if;
  if p_path !~ ('^' || auth.uid()::text || '/[A-Za-z0-9_-]{1,60}\.(jpg|png|webp)$') then raise exception 'invalid_photo'; end if;
  return p_path;
end;
$$;

drop function if exists public.submit_review(bigint, integer, text[], text);
create or replace function public.submit_review(p_order_item_id bigint, p_rating integer, p_tags text[] default '{}', p_comment text default null, p_photo text default null)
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
  insert into public.reviews (order_item_id, product_id, user_id, rating, tags, comment, photo)
  values (p_order_item_id, v_product, auth.uid(), p_rating, coalesce(p_tags, '{}'), nullif(left(trim(coalesce(p_comment, '')), 200), ''), public.own_photo(p_photo))
  on conflict (order_item_id) do update set rating = excluded.rating, tags = excluded.tags, comment = excluded.comment, photo = excluded.photo;
end;
$$;

drop function if exists public.product_reviews(bigint);
create or replace function public.product_reviews(p_product_id bigint)
returns table (rating integer, tags text[], comment text, author text, created_at timestamptz, photo text)
language sql stable security definer set search_path = ''
as $$
  select r.rating, r.tags, r.comment, coalesce(nullif(p.nickname, ''), 'Pelanggan'), r.created_at, r.photo
  from public.reviews r left join public.profiles p on p.id = r.user_id
  where r.product_id = p_product_id order by r.created_at desc limit 20;
$$;

create or replace function public.admin_remove_review_photo(p_order_item_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  update public.reviews set photo = null where order_item_id = p_order_item_id;
end;
$$;

drop function if exists public.submit_complaint(uuid, text, text, text);
create or replace function public.submit_complaint(p_branch_id uuid, p_category text, p_message text, p_order_code text default null, p_photo text default null)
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
  insert into public.complaints (user_id, branch_id, order_id, category, message, photo)
  values (auth.uid(), p_branch_id, v_order, p_category, trim(p_message), public.own_photo(p_photo)) returning id into v_id;
  perform public.notify_admins(p_branch_id, 'admin_complaint', 'Laporan pelanggan', left(trim(p_message), 100), '/admin/kafe', 'laporan:' || v_id);
end;
$$;

-- ---------- 4. Pesan patungan ---------------------------------------------
-- Tuan rumah membuat grup, teman masuk dengan kode dan menambah pesanannya sendiri,
-- lalu tuan rumah memesan sekali. Semua akses lewat fungsi di bawah, bukan langsung ke tabel.
create table if not exists public.group_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  host_id uuid not null references auth.users (id) on delete cascade,
  branch_id uuid not null references public.branches (id),
  status text not null default 'open' check (status in ('open', 'ordered', 'cancelled')),
  order_id bigint references public.orders (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '3 hours'
);
create table if not exists public.group_members (
  group_id uuid not null references public.group_orders (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  joined_at timestamptz not null default clock_timestamp(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user_idx on public.group_members (user_id, joined_at desc);
create table if not exists public.group_items (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.group_orders (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id bigint not null,
  quantity integer not null check (quantity between 1 and 50),
  options text[] not null default '{}',
  note text,
  -- Kosong selama grup terbuka (harga mengikuti menu). Dikunci saat dipesan.
  unit_price integer
);
create index if not exists group_items_group_idx on public.group_items (group_id);
alter table public.group_orders enable row level security;
alter table public.group_members enable row level security;
alter table public.group_items enable row level security;
revoke all on public.group_orders, public.group_members, public.group_items from anon, authenticated;

-- Rumus harga yang sama dengan place_order: harga menu (atau promo hari ini) + racikan.
create or replace function public.item_price(p_product_id bigint, p_options text[])
returns integer
language sql stable security definer set search_path = ''
as $$
  select (coalesce((select tp.promo_price from public.todays_promos() tp where tp.product_id = p.id), p.price)
          + coalesce((select sum(mo.price) from public.menu_options mo where mo.key = any (p_options)), 0))::integer
  from public.products p where p.id = p_product_id;
$$;

-- Mengunci grup dan memastikan pemanggil boleh mengubahnya.
create or replace function public.lock_group(p_group uuid, p_host_only boolean)
returns public.group_orders
language plpgsql
security definer
set search_path = ''
as $$
declare v_group public.group_orders;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_group from public.group_orders where id = p_group for update;
  if not found or not exists (select 1 from public.group_members where group_id = p_group and user_id = auth.uid()) then
    raise exception 'group_not_found';
  end if;
  if v_group.status <> 'open' or v_group.expires_at <= now() then raise exception 'group_closed'; end if;
  if p_host_only and v_group.host_id <> auth.uid() then raise exception 'group_host_only'; end if;
  return v_group;
end;
$$;

create or replace function public.in_open_group()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.group_members m join public.group_orders g on g.id = m.group_id
                 where m.user_id = auth.uid() and g.status = 'open' and g.expires_at > now());
$$;

create or replace function public.create_group(p_branch_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if public.in_open_group() then raise exception 'group_exists'; end if;
  if not exists (select 1 from public.branches where id = p_branch_id and is_active) then raise exception 'invalid_branch'; end if;
  insert into public.group_orders (host_id, branch_id) values (auth.uid(), p_branch_id) returning id into v_id;
  insert into public.group_members (group_id, user_id, name)
  values (v_id, auth.uid(), coalesce((select coalesce(nullif(nickname, ''), nullif(left(full_name, 15), '')) from public.profiles where id = auth.uid()), 'Pelanggan'));
end;
$$;

create or replace function public.join_group(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_group public.group_orders;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_group from public.group_orders
  where code = upper(trim(p_code)) and status = 'open' and expires_at > now() for update;
  if not found then raise exception 'group_not_found'; end if;
  if public.in_open_group() then raise exception 'group_exists'; end if;
  if (select count(*) from public.group_members where group_id = v_group.id) >= 15 then raise exception 'group_full'; end if;
  insert into public.group_members (group_id, user_id, name)
  values (v_group.id, auth.uid(), coalesce((select coalesce(nullif(nickname, ''), nullif(left(full_name, 15), '')) from public.profiles where id = auth.uid()), 'Pelanggan'));
end;
$$;

create or replace function public.add_group_items(p_group uuid, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_options text[];
begin
  perform public.lock_group(p_group, false);
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 then raise exception 'invalid_items'; end if;
  -- 30 = batas jenis item di place_order.
  if (select count(*) from public.group_items where group_id = p_group) + jsonb_array_length(p_items) > 30 then raise exception 'group_items_limit'; end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    if not exists (select 1 from public.products where id = (v_item ->> 'product_id')::bigint and is_available and not is_hidden) then
      raise exception 'out_of_stock: %', coalesce((select name from public.products where id = (v_item ->> 'product_id')::bigint), 'menu ini');
    end if;
    v_options := array(select jsonb_array_elements_text(coalesce(v_item -> 'options', '[]'::jsonb)));
    if (select count(*) from public.menu_options where key = any (v_options) and is_active) <> cardinality(v_options) then
      raise exception 'option_unavailable';
    end if;
    insert into public.group_items (group_id, user_id, product_id, quantity, options, note)
    values (p_group, auth.uid(), (v_item ->> 'product_id')::bigint, (v_item ->> 'quantity')::integer, v_options,
            nullif(left(trim(coalesce(v_item ->> 'note', '')), 100), ''));
  end loop;
end;
$$;

-- Pemilik item atau tuan rumah.
create or replace function public.remove_group_item(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.group_items;
  v_group public.group_orders;
begin
  select * into v_item from public.group_items where id = p_id;
  if not found then return; end if;
  v_group := public.lock_group(v_item.group_id, false);
  if v_item.user_id <> auth.uid() and v_group.host_id <> auth.uid() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.group_items where id = p_id;
end;
$$;

-- Tuan rumah keluar = grup bubar.
create or replace function public.leave_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_group public.group_orders;
begin
  v_group := public.lock_group(p_group, false);
  if v_group.host_id = auth.uid() then
    update public.group_orders set status = 'cancelled' where id = p_group;
    perform public.notify_user(m.user_id, 'group', 'Patungan dibatalkan', 'Tuan rumah membatalkan patungan ' || v_group.code || '.', '/patungan', 'patungan:' || p_group || ':batal:' || m.user_id)
    from public.group_members m where m.group_id = p_group and m.user_id <> auth.uid();
  else
    delete from public.group_items where group_id = p_group and user_id = auth.uid();
    delete from public.group_members where group_id = p_group and user_id = auth.uid();
  end if;
end;
$$;

create or replace function public.place_group_order(
  p_group uuid,
  p_fulfillment public.fulfillment_method,
  p_delivery_address text default null,
  p_extra jsonb default '{}'::jsonb
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.group_orders;
  v_items jsonb;
  v_order public.orders;
begin
  v_group := public.lock_group(p_group, true);
  select jsonb_agg(jsonb_build_object('product_id', i.product_id, 'quantity', i.quantity, 'options', i.options, 'note', i.note, 'person', m.name) order by m.joined_at, i.id)
  into v_items
  from public.group_items i join public.group_members m on m.group_id = i.group_id and m.user_id = i.user_id
  where i.group_id = p_group;
  if v_items is null then raise exception 'invalid_items'; end if;
  v_order := public.place_order(v_group.branch_id, p_fulfillment, v_items, p_delivery_address, 'Pesanan patungan', p_extra);
  update public.group_items set unit_price = public.item_price(product_id, options) where group_id = p_group;
  update public.group_orders set status = 'ordered', order_id = v_order.id where id = p_group;
  perform public.notify_user(m.user_id, 'group', 'Patungan sudah dipesan', 'Pesanan ' || v_order.code || ' masuk. Cek bagian yang harus kamu bayar.', '/patungan', 'patungan:' || p_group || ':pesan:' || m.user_id)
  from public.group_members m where m.group_id = p_group and m.user_id <> auth.uid();
  return v_order;
end;
$$;

-- Patungan terakhir yang masih terbuka, atau yang dipesan dalam 12 jam terakhir.
create or replace function public.my_group()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', g.id, 'code', g.code, 'status', g.status, 'host_id', g.host_id, 'expires_at', g.expires_at,
    'order', (select jsonb_build_object('code', o.code, 'status', o.status, 'fulfillment', o.fulfillment, 'total', o.total, 'discount', o.discount, 'tip', o.tip)
              from public.orders o where o.id = g.order_id),
    'members', (select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', m.name) order by m.joined_at)
                from public.group_members m where m.group_id = g.id),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'id', i.id, 'user_id', i.user_id, 'product_id', i.product_id, 'name', p.name, 'category', p.category, 'quantity', i.quantity,
                'options', i.options, 'note', i.note, 'unit_price', coalesce(i.unit_price, public.item_price(i.product_id, i.options)),
                'available', p.is_available and not p.is_hidden) order by i.id)
              from public.group_items i join public.products p on p.id = i.product_id where i.group_id = g.id), '[]'::jsonb))
  from public.group_members me join public.group_orders g on g.id = me.group_id
  where me.user_id = auth.uid()
    and ((g.status = 'open' and g.expires_at > now()) or (g.status = 'ordered' and g.created_at > now() - interval '12 hours'))
  order by me.joined_at desc limit 1;
$$;

-- ---------- 5. Izin fungsi ------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'place_order', 'set_birthday', 'my_daily', 'daily_check_in', 'own_photo', 'submit_review', 'product_reviews', 'admin_remove_review_photo',
      'submit_complaint', 'item_price', 'lock_group', 'in_open_group', 'create_group', 'join_group', 'add_group_items', 'remove_group_item',
      'leave_group', 'place_group_order', 'my_group')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname not in ('own_photo', 'item_price', 'lock_group', 'in_open_group') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
    if f.proname = 'product_reviews' then
      execute format('grant execute on function %s to anon', f.sig);
    end if;
  end loop;
end $$;

commit;

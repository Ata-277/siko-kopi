-- Hadiah 10 stempel: gratis 1 dari menu pilihan (Kopi Tubruk, Teh Tarik, Americano, Es Kopi Susu).
-- Jalankan sekali di Supabase SQL Editor. Aman kalau terjalankan dua kali.
-- Voucher yang sudah dimiliki pelanggan tidak berubah: tetap bebas pilih.
begin;

-- Ditandai di menunya, bukan dicari dari nama, jadi tetap jalan kalau namanya diganti.
alter table public.products add column if not exists stamp_reward boolean not null default false;
alter table public.vouchers add column if not exists product_ids bigint[];

do $$
begin
  if exists (select 1 from public.products where stamp_reward) then return; end if;
  update public.products set stamp_reward = true
  where lower(trim(name)) in ('kopi tubruk', 'teh tarik', 'americano', 'es kopi susu');
  if (select count(*) from public.products where stamp_reward) <> 4 then
    raise exception 'Empat menu hadiah tidak lengkap. Pastikan ada menu bernama Kopi Tubruk, Teh Tarik, Americano, dan Es Kopi Susu.';
  end if;
end;
$$;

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
    -- Voucher menu pilihan: hanya harga dasar menu itu yang gratis. Ukuran dan tambahannya tetap dibayar.
    if v_voucher.product_ids is not null then
      select coalesce(max(coalesce(tp.promo_price, pr.price)), 0) into v_max_drink
      from public.order_items oi
      join public.products pr on pr.id = oi.product_id
      left join public.todays_promos() tp on tp.product_id = pr.id
      where oi.order_id = v_order.id and pr.id = any (v_voucher.product_ids);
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

  -- 10 gelas = 1 gratis dari menu pilihan. Pilihannya disalin ke voucher, jadi janji lamanya tidak berubah.
  for n in (v_before / 10 + 1)..(v_after / 10) loop
    perform public.issue_voucher(new.user_id, 'Gratis 1 minuman pilihan', 'free_drink', 0, 35000, 0, 30, 'stempel:' || new.user_id || ':' || n);
    update public.vouchers set product_ids = (select array_agg(p.id order by p.price, p.id) from public.products p where p.stamp_reward)
    where dedupe_key = 'stempel:' || new.user_id || ':' || n;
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

commit;

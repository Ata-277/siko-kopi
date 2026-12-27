-- =====================================================================
-- Siko Kopi: racikan minuman (suhu, ukuran, gula, susu, tambahan, catatan).
-- Jalankan SETELAH 20261224000000_daily_promo.sql. Aman dijalankan ulang.
--
-- Ubah harga atau tandai habis langsung di tabel menu_options (Table Editor):
--   price = tambahan harga, is_active = false kalau stoknya habis.
-- =====================================================================
begin;

create table if not exists public.menu_options (
  key text primary key,
  group_key text not null check (group_key in ('suhu', 'ukuran', 'gula', 'susu', 'tambahan')),
  group_label text not null,
  label text not null,
  price integer not null default 0 check (price between 0 and 100000),
  sort integer not null,
  is_default boolean not null default false,
  is_active boolean not null default true
);

-- Sudah ada = dibiarkan, supaya harga dan stok yang kamu ubah tidak tertimpa.
insert into public.menu_options (key, group_key, group_label, label, price, sort, is_default) values
  ('suhu:panas',          'suhu',     'Suhu',     'Panas',         0,    1,  false),
  ('suhu:dingin',         'suhu',     'Suhu',     'Dingin',        0,    2,  false),
  ('suhu:es_sedikit',     'suhu',     'Suhu',     'Es sedikit',    0,    3,  false),
  ('suhu:tanpa_es',       'suhu',     'Suhu',     'Tanpa es',      0,    4,  false),
  ('ukuran:regular',      'ukuran',   'Ukuran',   'Regular',       0,    11, true),
  ('ukuran:large',        'ukuran',   'Ukuran',   'Large',         4000, 12, false),
  ('gula:normal',         'gula',     'Gula',     'Normal',        0,    21, true),
  ('gula:75',             'gula',     'Gula',     '75%',           0,    22, false),
  ('gula:50',             'gula',     'Gula',     '50%',           0,    23, false),
  ('gula:25',             'gula',     'Gula',     '25%',           0,    24, false),
  ('gula:0',              'gula',     'Gula',     '0%',            0,    25, false),
  ('susu:fresh',          'susu',     'Susu',     'Susu segar',    0,    31, true),
  ('susu:oat',            'susu',     'Susu',     'Oat',           6000, 32, false),
  ('susu:soy',            'susu',     'Susu',     'Kedelai',       5000, 33, false),
  ('susu:almond',         'susu',     'Susu',     'Almond',        7000, 34, false),
  ('tambahan:extra_shot', 'tambahan', 'Tambahan', 'Extra shot',    5000, 41, false),
  ('tambahan:vanila',     'tambahan', 'Tambahan', 'Sirup vanila',  4000, 42, false),
  ('tambahan:cincau',     'tambahan', 'Tambahan', 'Cincau',        4000, 43, false),
  ('tambahan:krim_keju',  'tambahan', 'Tambahan', 'Krim keju',     6000, 44, false)
on conflict (key) do nothing;

alter table public.menu_options enable row level security;
revoke all on public.menu_options from anon, authenticated;
grant select on public.menu_options to authenticated;
drop policy if exists menu_options_read on public.menu_options;
create policy menu_options_read on public.menu_options for select to authenticated using (true);

-- Kunci pilihan disimpan supaya "Pesan lagi" bisa mengulang racikan yang sama.
alter table public.order_items add column if not exists options text[] not null default '{}';

create or replace function public.place_order(
  p_branch_id uuid,
  p_fulfillment public.fulfillment_method,
  p_items jsonb,
  p_delivery_address text default null,
  p_note text default null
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

  select coalesce(nullif(p.nickname, ''), nullif(p.full_name, ''), 'Pelanggan')
  into v_name from public.profiles p where p.id = v_uid;

  insert into public.orders (user_id, branch_id, fulfillment, status, payment_status,
                             customer_name, delivery_address, note, summary, total)
  values (v_uid, p_branch_id, p_fulfillment, 'new', 'unpaid',
          coalesce(v_name, 'Pelanggan'),
          case when p_fulfillment = 'delivery' then left(trim(p_delivery_address), 200) end,
          nullif(left(trim(coalesce(p_note, '')), 200), ''),
          '', 0)
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty not between 1 and 50 then
      raise exception 'invalid_quantity';
    end if;
    select pr.id, pr.name, coalesce(tp.promo_price, pr.price) as price into v_product
    from public.products pr
    left join public.todays_promos() tp on tp.product_id = pr.id
    where pr.id = (v_item ->> 'product_id')::bigint;
    if not found then
      raise exception 'product_unavailable: %', v_item ->> 'product_id';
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
    v_summary := v_summary || (v_qty || 'x ' || v_product.name);
  end loop;

  update public.orders
  set total = v_total, summary = array_to_string(v_summary, ', ')
  where id = v_order.id
  returning * into v_order;

  insert into public.order_status_history (order_id, from_status, to_status, actor_id, actor_role, action, details)
  values (v_order.id, null, 'new', v_uid, 'customer', 'placed',
          jsonb_build_object('fulfillment', p_fulfillment, 'total', v_total));

  perform public.notify_customer(v_order);
  perform public.notify_branch_admins(v_order, 'admin_new_order',
    'Pesanan baru ' || v_order.code,
    v_order.summary || ' (' || replace(p_fulfillment::text, '_', '-') || ')');

  return v_order;
end;
$$;

commit;

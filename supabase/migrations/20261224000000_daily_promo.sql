-- =====================================================================
-- Siko Kopi: "Promo hari ini" bergilir otomatis, diskon dihitung server.
-- Jalankan SETELAH 20261221000000_admin_orders.sql. Aman dijalankan ulang.
--
-- 3 menu per hari, urut id, berganti tiap tengah malam WIB sampai semua kebagian.
-- Harga yang tampil (todays_promos) dan yang ditagih (place_order) dari sumber yang sama.
-- =====================================================================
begin;

-- Aplikasi harus boleh membaca menu. Tanpa ini Home memakai menu cadangan dari internet
-- yang id-nya beda, sehingga pesanan tercatat sebagai menu lain.
grant select on public.products to authenticated;

create or replace function public.todays_promos()
returns table (product_id bigint, promo_price integer)
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (
    select 3 as per_day, 20 as percent,
           ((now() at time zone 'Asia/Jakarta')::date - date '2026-01-01')::bigint as day_no
  ),
  menu as (
    select id, price, row_number() over (order by id) - 1 as pos, count(*) over () as total
    from public.products
    -- Lewati data uji performa ("... Varian 13" dst). Filter yang sama ada di productService.ts.
    where name !~ ' Varian [0-9]+$'
  )
  select menu.id::bigint, round(menu.price * (100 - cfg.percent) / 100.0)::integer
  from menu, cfg
  -- shortcut: menu baru yang ditambah siang hari bisa menggeser giliran hari itu; simpan jadwal di tabel kalau itu mengganggu.
  where (menu.pos - (cfg.day_no * cfg.per_day) % menu.total + menu.total) % menu.total < cfg.per_day
$$;

revoke execute on function public.todays_promos() from public, anon;
grant execute on function public.todays_promos() to authenticated;

-- Sama dengan versi sebelumnya; bedanya harga memakai harga promo kalau menunya sedang promo.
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
    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity, customization)
    values (v_order.id, v_product.id, v_product.name, v_product.price, v_qty,
            coalesce(v_item -> 'customization', '{}'::jsonb));
    v_total := v_total + v_product.price * v_qty;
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

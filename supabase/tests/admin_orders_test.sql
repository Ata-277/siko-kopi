-- =====================================================================
-- Tes keamanan & alur pesanan admin. Jalankan di SQL Editor SETELAH migrasi.
-- Semua data uji dibuat di dalam transaksi lalu di-ROLLBACK (database tetap bersih).
-- Berhasil jika di akhir muncul: "SEMUA TES LULUS". Gagal = muncul ERROR "TES GAGAL: ...".
-- =====================================================================
begin;
-- Kafe dibuat buka 24 jam supaya tes tidak tergantung jam berapa dijalankan.
update public.cafe_info set hours = (select jsonb_agg('{"open":"00:00","close":"00:00"}'::jsonb) from generate_series(1, 7)), is_paused = false, delivery_paused = false;

create function pg_temp.as_user(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_id::text, true);
end $$;

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

create function pg_temp.check(p_ok boolean, p_name text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then
    raise exception 'TES GAGAL: %', p_name;
  end if;
  raise notice 'lulus: %', p_name;
end $$;

-- Jalankan SQL dan pastikan GAGAL dengan pesan yang mengandung p_pattern.
create function pg_temp.expect_error(p_sql text, p_pattern text, p_name text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm ilike '%' || p_pattern || '%' then
      raise notice 'lulus: % (%)', p_name, sqlerrm;
      return;
    end if;
    raise exception 'TES GAGAL: % -> error lain: %', p_name, sqlerrm;
  end;
  raise exception 'TES GAGAL: % -> seharusnya ditolak', p_name;
end $$;

do $$
declare
  c_a   uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  c_b   uuid := 'aaaaaaaa-0000-4000-8000-000000000002';
  adm1  uuid := 'aaaaaaaa-0000-4000-8000-000000000003';
  adm2  uuid := 'aaaaaaaa-0000-4000-8000-000000000004';
  br1   uuid;
  br2   uuid;
  prod  bigint;
  v_price integer;
  o     public.orders;
  od    public.orders;
  n     integer;
begin
  -- ---------- data uji ----------
  perform pg_temp.as_owner();
  insert into auth.users (id, email, raw_user_meta_data, aud, role) values
    (c_a,  'tes.a@siko.test',  '{"nickname":"Rara","role":"bos"}', 'authenticated', 'authenticated'),
    (c_b,  'tes.b@siko.test',  '{}', 'authenticated', 'authenticated'),
    (adm1, 'tes.admin1@siko.test', '{}', 'authenticated', 'authenticated'),
    (adm2, 'tes.admin2@siko.test', '{}', 'authenticated', 'authenticated');
  select id into br1 from public.branches where code = 'MLG-01';
  insert into public.branches (code, name) values ('TES-02', 'Cabang Uji') returning id into br2;
  update public.profiles set role = 'admin' where id in (adm1, adm2);
  insert into public.admin_branches values (adm1, br1), (adm2, br2);
  select p.id, coalesce((select t.promo_price from public.todays_promos() t where t.product_id = p.id), p.price)
  into prod, v_price from public.products p order by p.id limit 1;
  perform pg_temp.check(prod is not null, 'ada minimal satu produk di tabel products');

  perform pg_temp.check((select role from public.profiles where id = c_a) = 'customer',
    'metadata "role":"bos" tidak membuat akun jadi admin');

  -- ---------- pelanggan memesan ----------
  perform pg_temp.as_user(c_a);
  o := public.place_order(br1, 'dine_in',
         jsonb_build_array(jsonb_build_object('product_id', prod, 'quantity', 2, 'price', 1,
                                              'customization', jsonb_build_object('size', 'L'))));
  perform pg_temp.check(o.status = 'new' and o.user_id = c_a, 'pesanan baru berstatus new milik pelanggan');
  perform pg_temp.check(o.total = v_price * 2, 'total dihitung server dari tabel products (harga dari aplikasi diabaikan)');
  perform pg_temp.check(o.code like 'SK-%', 'kode pesanan SK-xxxxxx');
  perform pg_temp.check((select count(*) from public.notifications where order_id = o.id) = 1,
    'pelanggan hanya melihat notifikasinya sendiri');

  -- ---------- pelanggan tidak bisa aksi admin ----------
  perform pg_temp.expect_error(format('select public.admin_transition_order(%s, ''new'', ''confirmed'')', o.id),
    'forbidden', 'pelanggan tidak bisa mengubah status lewat RPC admin');
  perform pg_temp.expect_error(format('update public.orders set status = ''completed'' where id = %s', o.id),
    'permission denied', 'pelanggan tidak bisa UPDATE orders langsung');
  perform pg_temp.expect_error('insert into public.orders (summary, total) values (''x'', 1)',
    'permission denied', 'pelanggan tidak bisa INSERT orders langsung (jalur aplikasi lama ditutup)');
  perform pg_temp.expect_error(format('insert into public.order_status_history (order_id, to_status, action) values (%s, ''completed'', ''x'')', o.id),
    'permission denied', 'pelanggan tidak bisa menulis audit log');
  perform pg_temp.expect_error(format('delete from public.order_status_history where order_id = %s', o.id),
    'permission denied', 'pelanggan tidak bisa menghapus audit log');
  perform pg_temp.expect_error(format('insert into public.notifications (recipient_id, kind, title, body, dedupe_key) values (%L, ''x'', ''x'', ''x'', ''x'')', c_a),
    'permission denied', 'pelanggan tidak bisa membuat notifikasi palsu');
  perform pg_temp.expect_error(format('update public.profiles set role = ''admin'' where id = %L', c_a),
    'permission denied', 'pelanggan tidak bisa menaikkan role sendiri');
  update public.profiles set nickname = 'Rara2' where id = c_a;
  perform pg_temp.check((select nickname from public.profiles where id = c_a) = 'Rara2', 'pelanggan boleh mengubah nama panggilan');
  perform pg_temp.expect_error(format('select public.admin_mark_paid(%s)', o.id), 'forbidden', 'pelanggan tidak bisa menandai lunas');
  perform pg_temp.expect_error(format('insert into public.admin_branches values (%L, %L)', c_a, br1),
    'permission denied', 'pelanggan tidak bisa memberi dirinya akses cabang');

  -- ---------- pelanggan lain tidak melihat pesanan orang ----------
  perform pg_temp.as_user(c_b);
  perform pg_temp.check((select count(*) from public.orders where id = o.id) = 0, 'pelanggan B tidak melihat pesanan A');
  perform pg_temp.check((select count(*) from public.order_status_history where order_id = o.id) = 0, 'pelanggan B tidak melihat riwayat pesanan A');
  perform pg_temp.expect_error(format('select public.customer_cancel_order(%s)', o.id), 'order_not_found', 'pelanggan B tidak bisa membatalkan pesanan A');

  -- ---------- admin cabang lain ----------
  perform pg_temp.as_user(adm2);
  perform pg_temp.check((select count(*) from public.orders where id = o.id) = 0, 'admin cabang lain tidak melihat pesanan');
  perform pg_temp.expect_error(format('select public.admin_transition_order(%s, ''new'', ''confirmed'')', o.id),
    'cabang lain', 'admin cabang lain tidak bisa mengelola pesanan');
  perform pg_temp.check((select count(*) from public.notifications where order_id = o.id) = 0, 'admin cabang lain tidak dapat notifikasi pesanan');

  -- ---------- admin cabang yang benar ----------
  perform pg_temp.as_user(adm1);
  perform pg_temp.check((select count(*) from public.notifications where order_id = o.id and kind = 'admin_new_order') = 1,
    'admin cabang menerima notifikasi pesanan baru');
  perform public.admin_acknowledge_order(o.id);
  perform pg_temp.expect_error(format('select public.admin_transition_order(%s, ''new'', ''ready'')', o.id),
    'invalid_transition', 'transisi melompat (new -> ready) ditolak');
  perform public.admin_transition_order(o.id, 'new', 'confirmed');
  perform pg_temp.expect_error(format('select public.admin_transition_order(%s, ''new'', ''confirmed'')', o.id),
    'stale_status', 'klik ganda / update duplikat ditolak');
  perform public.admin_transition_order(o.id, 'confirmed', 'preparing');
  perform public.admin_transition_order(o.id, 'preparing', 'ready');
  perform pg_temp.expect_error(format('select public.admin_transition_order(%s, ''ready'', ''courier_pickup'')', o.id),
    'invalid_transition', 'dine-in tidak bisa masuk alur kurir');
  perform public.admin_mark_paid(o.id);
  perform pg_temp.expect_error(format('select public.admin_mark_paid(%s)', o.id), 'already_paid', 'tandai lunas dua kali ditolak');
  od := public.admin_transition_order(o.id, 'ready', 'completed');
  perform pg_temp.check(od.status = 'completed', 'admin menyelesaikan pesanan dine-in');
  perform pg_temp.expect_error(format('select public.admin_transition_order(%s, ''completed'', ''new'')', o.id),
    'invalid_transition', 'pesanan selesai tidak bisa dibuka lagi');

  -- ---------- notifikasi & audit ----------
  perform pg_temp.as_user(c_a);
  select count(*) into n from public.notifications where order_id = o.id and kind = 'order_status';
  perform pg_temp.check(n = 5, 'pelanggan dapat 5 notifikasi status (new, confirmed, preparing, ready, completed), tanpa duplikat');
  perform pg_temp.check((select count(*) from public.notifications where order_id = o.id and kind = 'payment') = 1, 'notifikasi pembayaran diterima');
  perform pg_temp.check((select bool_and(created_at is not null and order_id = o.id and status is not null) from public.notifications where order_id = o.id),
    'notifikasi menyimpan pesanan, status, dan waktu');
  perform pg_temp.check((select count(*) from public.order_status_history where order_id = o.id) = 7,
    'audit: placed, acknowledged, 4 perubahan status, pembayaran');
  perform pg_temp.check((select count(*) from public.order_status_history where order_id = o.id and actor_role = 'admin' and actor_id = adm1) = 6,
    'audit mencatat ID admin pelaku');
  perform pg_temp.as_owner();
  perform pg_temp.expect_error(format('delete from public.order_status_history where order_id = %s', o.id),
    'audit_immutable', 'audit log tidak bisa dihapus bahkan oleh pemilik database');

  -- ---------- alur delivery ----------
  perform pg_temp.as_user(c_a);
  perform pg_temp.expect_error(format('select public.place_order(%L, ''delivery'', %L)', br1,
      jsonb_build_array(jsonb_build_object('product_id', prod, 'quantity', 1))::text),
    'address_required', 'delivery wajib alamat');
  perform pg_temp.expect_error(format('select public.place_order(%L, ''takeaway'', %L)', br1,
      jsonb_build_array(jsonb_build_object('product_id', -99, 'quantity', 1))::text),
    'product_unavailable', 'produk yang tidak ada ditolak');
  perform pg_temp.expect_error(format('select public.place_order(%L, ''takeaway'', %L)', br1,
      jsonb_build_array(jsonb_build_object('product_id', prod, 'quantity', 0))::text),
    'invalid_quantity', 'jumlah 0 ditolak');
  od := public.place_order(br1, 'delivery', jsonb_build_array(jsonb_build_object('product_id', prod, 'quantity', 1)),
                           'Jl. Sumbersari No. 10, Malang');
  perform pg_temp.as_user(adm1);
  perform public.admin_transition_order(od.id, 'new', 'confirmed');
  perform public.admin_transition_order(od.id, 'confirmed', 'preparing');
  perform public.admin_transition_order(od.id, 'preparing', 'ready');
  perform pg_temp.expect_error(format('select public.admin_transition_order(%s, ''ready'', ''completed'')', od.id),
    'invalid_transition', 'delivery tidak bisa langsung selesai sebelum dikirim');
  perform public.admin_transition_order(od.id, 'ready', 'courier_pickup');
  perform public.admin_transition_order(od.id, 'courier_pickup', 'on_the_way');
  perform public.admin_transition_order(od.id, 'on_the_way', 'delivered');
  od := public.admin_transition_order(od.id, 'delivered', 'completed');
  perform pg_temp.check(od.status = 'completed', 'alur delivery lengkap sampai selesai');

  -- ---------- tolak & batal ----------
  perform pg_temp.as_user(c_a);
  od := public.place_order(br1, 'takeaway', jsonb_build_array(jsonb_build_object('product_id', prod, 'quantity', 1)));
  perform pg_temp.as_user(adm1);
  perform pg_temp.expect_error(format('select public.admin_transition_order(%s, ''new'', ''rejected'')', od.id),
    'reason_required', 'menolak pesanan wajib alasan');
  od := public.admin_transition_order(od.id, 'new', 'rejected', 'Stok susu habis');
  perform pg_temp.check(od.status = 'rejected', 'admin menolak pesanan dengan alasan');

  perform pg_temp.as_user(c_a);
  od := public.place_order(br1, 'takeaway', jsonb_build_array(jsonb_build_object('product_id', prod, 'quantity', 1)));
  od := public.customer_cancel_order(od.id);
  perform pg_temp.check(od.status = 'cancelled', 'pelanggan membatalkan pesanan yang belum dikonfirmasi');
  perform pg_temp.as_user(adm1);
  perform pg_temp.check((select count(*) from public.notifications where order_id = od.id and kind = 'admin_order_cancelled') = 1,
    'admin diberi tahu saat pelanggan membatalkan');

  perform pg_temp.as_owner();
  raise notice '==================== SEMUA TES LULUS ====================';
end $$;

rollback;

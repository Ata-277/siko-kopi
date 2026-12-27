-- Tes fitur kafe lengkap. Semua perubahan dibatalkan (rollback) di akhir.
begin;
create function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'GAGAL: %', label; end if; raise notice 'lulus: %', label; end $$;
create function pg_temp.err(q text, want text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm like '%' || want || '%' then raise notice 'lulus: %', label; return; end if;
    raise exception 'GAGAL: % (dapat: %)', label, sqlerrm;
  end;
  raise exception 'GAGAL: % (tidak ada error)', label;
end $$;
create function pg_temp.login(u uuid) returns void language plpgsql as $$
begin perform set_config('role', case when u is null then 'anon' else 'authenticated' end, true), set_config('request.jwt.claim.sub', coalesce(u::text, ''), true); end $$;
create function pg_temp.root() returns void language plpgsql as $$ begin perform set_config('role', 'postgres', true); end $$;
create function pg_temp.pesan(items jsonb, ex jsonb default '{}', f public.fulfillment_method default 'takeaway') returns public.orders language sql as $$
  select public.place_order((select id from public.branches where code = 'MLG-01'), f, items, 'Jl. Contoh No. 10 Malang', null, ex) $$;
create function pg_temp.selesai(o public.orders) returns void language plpgsql as $$
begin
  perform public.admin_transition_order(o.id, 'new', 'confirmed'); perform public.admin_transition_order(o.id, 'confirmed', 'preparing');
  perform public.admin_transition_order(o.id, 'preparing', 'ready'); perform public.admin_transition_order(o.id, 'ready', 'completed');
end $$;

do $$
declare
  a uuid := 'c1c1c1c1-0000-4000-8000-000000000001'; b uuid := 'c1c1c1c1-0000-4000-8000-000000000002';
  adm uuid := 'c1c1c1c1-0000-4000-8000-000000000003';
  br uuid; p1 bigint; p2 bigint; o public.orders; o2 public.orders; v public.vouchers; pr public.products; n int; t text; s record; oi bigint;
  buka jsonb := (select jsonb_agg('{"open":"00:00","close":"00:00"}'::jsonb) from generate_series(1, 7));
  libur jsonb := '[null,null,null,null,null,null,null]';
  jam jsonb := '[{"open":"08:00","close":"22:00"},{"open":"18:00","close":"02:00"},null,null,null,null,null]';
begin
  insert into auth.users (id, email) values (a, 'ka@x.com'), (b, 'kb@x.com'), (adm, 'kadm@x.com');
  update public.profiles set role = 'admin' where id = adm;
  select id into br from public.branches where code = 'MLG-01';
  insert into public.admin_branches values (adm, br);
  update public.cafe_info set hours = buka, is_paused = false, delivery_paused = false where branch_id = br;

  -- jam buka (2026-12-27 = Minggu, 2026-12-28 = Senin)
  perform pg_temp.ok(public.cafe_closes_at(jam, '2026-12-27 21:59+07') = '2026-12-27 22:00+07', 'buka sampai 22.00');
  perform pg_temp.ok(public.cafe_closes_at(jam, '2026-12-27 22:00+07') is null, 'tutup tepat jam 22.00');
  perform pg_temp.ok(public.cafe_closes_at(jam, '2026-12-29 01:30+07') = '2026-12-29 02:00+07', 'buka lewat tengah malam');
  perform pg_temp.ok(public.cafe_closes_at(jam, '2026-12-29 12:00+07') is null, 'hari libur');
  perform pg_temp.ok(public.cafe_closes_at(buka, now()) is not null, '00:00-00:00 berarti 24 jam');

  -- admin: menu
  perform pg_temp.login(a);
  perform pg_temp.err('select public.admin_save_product(null, ''{"name":"Hack","price":1000}'')', 'not_admin', 'pelanggan tidak bisa menambah menu');
  perform pg_temp.err('update public.cafe_info set is_paused = true where false; insert into public.announcements(body, expires_at) values (''hai semua'', now())', 'row-level security', 'pelanggan tidak bisa menulis pengumuman');
  update public.cafe_info set is_paused = true; get diagnostics n = row_count;
  perform pg_temp.ok(n = 0, 'pelanggan tidak bisa menutup kafe');
  perform pg_temp.ok((select count(*) from public.promo_codes) = 0, 'pelanggan tidak bisa melihat daftar kode promo');
  perform pg_temp.login(adm);
  pr := public.admin_save_product(null, '{"name":"Kopi Uji","price":20000,"category":"kopi","kcal":"120","tasting":"nutty"}'); p1 := pr.id;
  pr := public.admin_save_product(null, '{"name":"Roti Uji","price":15000,"category":"makanan"}'); p2 := pr.id;
  pr := public.admin_save_product(p1, '{"name":"Kopi Uji","price":21000,"category":"kopi"}');
  perform pg_temp.ok(pr.price = 21000 and pr.kcal is null, 'admin mengubah menu');
  perform pg_temp.err('select public.admin_save_product(null, ''{"name":"kopi uji","price":20000}'')', 'duplicate_name', 'nama menu dobel');
  perform pg_temp.err('select public.admin_save_product(null, ''{"name":"Aneh","price":20000,"category":"xx"}'')', 'invalid_category', 'kategori palsu');
  insert into public.announcements (body, expires_at) values ('Croissant baru keluar oven', now() + interval '2 hours');
  insert into public.promo_codes (code, description, kind, value, min_total, max_uses) values ('UJI5', 'uji', 'amount', 5000, 30000, 1);
  -- promo harian bisa mengenai menu uji: samakan harga supaya hitungan di bawah pasti
  perform pg_temp.root();
  update public.products set stamp_reward = (id = p1);
  create or replace function public.todays_promos() returns table (product_id bigint, promo_price integer) language sql stable security definer set search_path = '' as 'select 0::bigint, 0 where false';

  -- tamu
  perform pg_temp.login(null);
  perform pg_temp.ok((select count(*) from public.products where id = p1) = 1, 'tamu bisa melihat menu');
  perform pg_temp.ok((select count(*) from public.announcements) >= 1, 'tamu bisa melihat pengumuman');
  select * into s from public.cafe_status(br);
  perform pg_temp.ok(s.is_open and s.active_orders is not null, 'tamu bisa melihat status kafe');
  perform pg_temp.err('select pg_temp.pesan(''[]'')', 'permission denied', 'tamu tidak bisa memesan');

  -- stok
  perform pg_temp.login(adm); perform public.admin_set_product_flags(p1, false, false);
  perform pg_temp.login(a);
  t := format('[{"product_id":%s,"quantity":1}]', p1);
  perform pg_temp.err(format('select pg_temp.pesan(%L)', t), 'out_of_stock', 'menu habis ditolak');
  perform pg_temp.login(adm); perform public.admin_set_product_flags(p1, true, false);

  -- tutup / jadwal
  update public.cafe_info set hours = libur where branch_id = br;
  perform pg_temp.login(a);
  perform pg_temp.err(format('select pg_temp.pesan(%L)', t), 'cafe_closed', 'pesan saat tutup ditolak');
  perform pg_temp.err(format('select pg_temp.pesan(%L, %L)', t, jsonb_build_object('pickup_at', now() + interval '2 hours')), 'schedule_closed', 'jadwal saat libur ditolak');
  perform pg_temp.login(adm); update public.cafe_info set hours = buka, delivery_paused = true where branch_id = br;
  perform pg_temp.login(a);
  perform pg_temp.err(format('select pg_temp.pesan(%L, ''{}'', ''delivery'')', t), 'delivery_paused', 'antar sedang dijeda');
  perform pg_temp.err(format('select pg_temp.pesan(%L, %L)', t, jsonb_build_object('pickup_at', now() + interval '9 days')), 'invalid_schedule', 'jadwal terlalu jauh');
  perform pg_temp.err(format('select pg_temp.pesan(%L, %L, ''dine_in'')', t, jsonb_build_object('pickup_at', now() + interval '2 hours')), 'invalid_schedule', 'jadwal hanya untuk ambil sendiri');
  o := pg_temp.pesan(t::jsonb, jsonb_build_object('pickup_at', now() + interval '2 hours', 'tumbler', true, 'no_straw', true));
  perform pg_temp.ok(o.pickup_at is not null and o.total = 19000 and o.discount = 2000 and o.no_straw, 'pesanan terjadwal + potongan tumbler');
  o2 := pg_temp.pesan(t::jsonb, '{"table_no":" K01 ","tumbler":false}', 'dine_in');
  perform pg_temp.ok(o2.table_no = 'K01' and o2.queue_no = o.queue_no + 1, 'nomor meja & nomor antrean berurutan');

  -- kode promo
  perform pg_temp.err(format('select pg_temp.pesan(%L, ''{"promo_code":"NGAWUR"}'')', t), 'promo_invalid', 'kode palsu');
  perform pg_temp.err(format('select pg_temp.pesan(%L, ''{"promo_code":"UJI5"}'')', t), 'voucher_min_total', 'belum mencapai minimum');
  t := format('[{"product_id":%s,"quantity":2},{"product_id":%s,"quantity":1}]', p1, p2);
  o := pg_temp.pesan(t::jsonb, '{"promo_code":"uji5"}');
  perform pg_temp.ok(o.subtotal = 57000 and o.total = 52000 and o.discount_label = 'Kode UJI5', 'kode promo memotong harga');
  perform pg_temp.err(format('select pg_temp.pesan(%L, ''{"promo_code":"UJI5"}'')', t), 'promo_used', 'kode sekali per akun');
  perform pg_temp.login(b);
  perform pg_temp.err(format('select pg_temp.pesan(%L, ''{"promo_code":"UJI5"}'')', t), 'promo_full', 'kuota kode habis');
  perform pg_temp.login(a); perform public.customer_cancel_order(o.id);
  perform pg_temp.ok((public.check_promo_code('UJI5')).code = 'UJI5', 'kode kembali setelah pesanan batal');
  o := pg_temp.pesan(t::jsonb, '{"promo_code":"SENJA20"}');
  perform pg_temp.ok(o.discount = 10000, 'SENJA20 dibatasi maksimal Rp10.000');

  -- referral
  select referral_code into t from public.my_loyalty();
  perform pg_temp.err(format('select public.apply_referral(%L)', t), 'referral_self', 'kode sendiri ditolak');
  perform pg_temp.login(b); perform public.apply_referral(lower(t));
  perform pg_temp.err(format('select public.apply_referral(%L)', t), 'referral_used', 'referral sekali saja');

  -- stempel: 10 kopi + 5 roti = 10 gelas
  o := pg_temp.pesan(format('[{"product_id":%s,"quantity":10},{"product_id":%s,"quantity":5}]', p1, p2)::jsonb);
  perform pg_temp.login(adm); perform pg_temp.selesai(o);
  perform pg_temp.login(b);
  perform pg_temp.ok((select cups from public.my_loyalty()) = 10, 'makanan tidak dihitung sebagai gelas');
  perform pg_temp.ok((select count(*) from public.vouchers) = 2, 'dapat voucher stempel + referral');
  perform pg_temp.ok((select count(*) from public.notifications where kind = 'reward' and screen = '/hadiah') = 2, 'voucher memberi notifikasi');
  perform pg_temp.login(a);
  perform pg_temp.ok((select count(*) from public.vouchers) = 1, 'pengajak dapat voucher, tidak melihat milik orang lain');
  perform pg_temp.login(b);

  -- pakai voucher gratis
  select * into v from public.vouchers where kind = 'free_drink';
  perform pg_temp.ok(v.product_ids = array[p1], 'voucher stempel menyimpan menu pilihan');
  perform pg_temp.err(format('select pg_temp.pesan(%L, %L)', format('[{"product_id":%s,"quantity":1}]', (select id from public.products where id <> p1 and category = 'kopi' and is_available and stock_left is null limit 1)), jsonb_build_object('voucher_id', v.id)), 'voucher_min_total', 'menu di luar pilihan tidak gratis');
  perform pg_temp.ok((select used_at is null from public.vouchers where id = v.id), 'voucher tidak hangus saat ditolak server');
  o := pg_temp.pesan(format('[{"product_id":%s,"quantity":1,"options":["ukuran:large"]}]', p1)::jsonb, jsonb_build_object('voucher_id', v.id));
  perform pg_temp.ok(o.discount = 21000 and o.total = 4000, 'ukuran besar tetap dibayar');
  perform public.customer_cancel_order(o.id);
  t := format('[{"product_id":%s,"quantity":1},{"product_id":%s,"quantity":1}]', p1, p2);
  o := pg_temp.pesan(t::jsonb, jsonb_build_object('voucher_id', v.id));
  perform pg_temp.ok(o.total = 15000 and o.discount = 21000, 'gratis 1 minuman, bukan makanan');
  perform pg_temp.err(format('select pg_temp.pesan(%L, %L)', t, jsonb_build_object('voucher_id', v.id)), 'voucher_invalid', 'voucher sekali pakai');
  perform pg_temp.login(adm); perform public.admin_transition_order(o.id, 'new', 'rejected', 'uji');
  perform pg_temp.login(b);
  perform pg_temp.ok((select used_at is null from public.vouchers where id = v.id), 'voucher kembali saat ditolak');

  -- kado
  t := public.gift_voucher(v.id);
  perform pg_temp.err(format('select pg_temp.pesan(%L, %L)', format('[{"product_id":%s,"quantity":1}]', p1), jsonb_build_object('voucher_id', v.id)), 'voucher_invalid', 'voucher yang dikado tidak bisa dipakai');
  perform pg_temp.err(format('select public.claim_voucher(%L)', t), 'gift_self', 'tidak bisa klaim kado sendiri');
  perform pg_temp.login(a); perform public.claim_voucher(t);
  perform pg_temp.err(format('select public.claim_voucher(%L)', t), 'gift_invalid', 'kado sekali klaim');
  perform pg_temp.ok(exists (select 1 from public.vouchers where id = v.id), 'kado pindah ke teman');

  -- tier & misi
  for i in 1..3 loop
    o := pg_temp.pesan(format('[{"product_id":%s,"quantity":7}]', p1)::jsonb);
    perform pg_temp.login(adm); perform pg_temp.selesai(o); perform pg_temp.login(a);
  end loop;
  perform pg_temp.ok((select count(*) from public.vouchers where title = 'Bonus naik Silver') = 1, '21 gelas: bonus Silver');
  perform pg_temp.ok((select count(*) from public.vouchers where title = 'Gratis 1 minuman pilihan') = 3, '21 gelas: 2 stempel penuh (+1 kado)');
  perform pg_temp.ok((select count(*) from public.vouchers where title = 'Misi 3x minggu ini') = 1, 'misi mingguan');
  perform pg_temp.err('update public.vouchers set value = 999999', 'permission denied', 'voucher tidak bisa diubah pelanggan');
  perform pg_temp.err('select public.issue_voucher(auth.uid(), ''x'', ''amount'', 99999, null, 0, 30, ''x'')', 'permission denied', 'voucher tidak bisa dibuat pelanggan');

  -- ulasan
  select id into oi from public.order_items where order_id = o.id limit 1;
  perform public.submit_review(oi, 4, array['kopi pas'], ' enak ');
  perform public.submit_review(oi, 5, array['kopi pas'], 'enak');
  perform pg_temp.login(b);
  perform pg_temp.err(format('select public.submit_review(%s, 1)', oi), 'review_not_allowed', 'tidak bisa mengulas pesanan orang');
  perform pg_temp.ok((select average = 5.0 and total = 1 from public.product_ratings() where product_id = p1), 'rating rata-rata, ulasan bisa diperbarui');
  perform pg_temp.ok((select count(*) from public.popular_products() where product_id = p1) = 1, 'menu terlaris');

  -- reservasi
  perform pg_temp.err(format('select public.create_reservation(%L, now(), 4, ''wfc'')', br), 'reservation_time', 'reservasi mendadak ditolak');
  perform public.create_reservation(br, now() + interval '2 days', 4, 'nongkrong', 'dekat colokan');
  select count(*) into n from public.reservations;
  perform pg_temp.ok(n = 1, 'reservasi dibuat');
  perform pg_temp.login(a);
  perform pg_temp.ok((select count(*) from public.reservations) = 0, 'reservasi orang lain tidak terlihat');
  perform pg_temp.login(adm);
  perform pg_temp.ok(exists (select 1 from public.notifications where kind = 'admin_reservation' and screen = '/admin/kafe'), 'admin diberi tahu reservasi');
  perform public.admin_decide_reservation((select id from public.reservations where user_id = b), true, 'Meja 5');
  perform pg_temp.login(b);
  perform pg_temp.ok((select status from public.reservations) = 'confirmed', 'reservasi dikonfirmasi');

  -- komplain
  perform pg_temp.err(format('select public.submit_complaint(%L, ''salah'', ''esnya kebanyakan'', ''SK-999999'')', br), 'order_not_found', 'kode pesanan orang/palsu ditolak');
  perform public.submit_complaint(br, 'salah', 'esnya kebanyakan');
  perform pg_temp.login(adm);
  perform public.admin_reply_complaint((select id from public.complaints where user_id = b), 'Maaf ya, kami ganti.', true);
  perform pg_temp.ok(public.admin_broadcast('Happy hour', 'Diskon jam 3 sore') >= 2, 'siaran ke pelanggan');
  perform pg_temp.login(b);
  perform pg_temp.ok((select count(*) from public.vouchers where title = 'Permintaan maaf kami') = 1, 'komplain dibalas + voucher');
  perform pg_temp.err('select public.admin_broadcast(''abc'', ''abc'')', 'not_admin', 'pelanggan tidak bisa siaran');

  -- hapus akun
  o := pg_temp.pesan(format('[{"product_id":%s,"quantity":1,"note":"alergi kacang"}]', p1)::jsonb);
  perform pg_temp.err('select public.delete_my_account()', 'active_orders', 'hapus akun menunggu pesanan aktif');
  perform public.customer_cancel_order(o.id);
  perform public.delete_my_account();
  perform pg_temp.login(adm);
  perform pg_temp.err('select public.delete_my_account()', 'admin_cannot_delete', 'admin tidak bisa hapus akun dari aplikasi');
  perform pg_temp.root();
  perform pg_temp.ok(not exists (select 1 from auth.users where id = b) and not exists (select 1 from public.vouchers where user_id = b), 'akun & datanya terhapus');
  perform pg_temp.ok((select user_id is null and customer_name = 'Akun dihapus' from public.orders where id = o.id)
    and not exists (select 1 from public.order_items where order_id = o.id and customization ? 'Catatan'), 'pesanan tetap ada tanpa data pribadi');
  perform pg_temp.err(format('update public.order_status_history set action = ''x'' where order_id = %s', o.id), 'audit_immutable', 'audit tetap tidak bisa diubah');
  raise notice '==================== SEMUA TES KAFE LULUS ====================';
end $$;
rollback;

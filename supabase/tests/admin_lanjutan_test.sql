-- Tes owner/staff, kuota, shift, dan audit log. Semua perubahan dibatalkan (rollback) di akhir.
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
  a uuid := 'e3e3e3e3-0000-4000-8000-000000000001'; own uuid := 'e3e3e3e3-0000-4000-8000-000000000002'; stf uuid := 'e3e3e3e3-0000-4000-8000-000000000003';
  br uuid; p1 bigint; p2 bigint; o public.orders; o2 public.orders; s record; t text; n int; c bigint; sid bigint;
begin
  insert into auth.users (id, email) values (a, 'pel@x.com'), (own, 'own@x.com'), (stf, 'staf@x.com');
  update public.profiles set role = 'admin', nickname = 'Bos' where id = own;
  update public.profiles set nickname = 'Dina' where id = stf;
  select id into br from public.branches where code = 'MLG-01';
  insert into public.admin_branches values (own, br);
  update public.cafe_info set hours = (select jsonb_agg('{"open":"00:00","close":"00:00"}'::jsonb) from generate_series(1, 7)), is_paused = false, delivery_paused = false;
  create or replace function public.todays_promos() returns table (product_id bigint, promo_price integer) language sql stable security definer set search_path = '' as 'select 0::bigint, 0 where false';

  -- staff
  perform pg_temp.login(a);
  perform pg_temp.err('select public.owner_set_staff(''pel@x.com'', true)', 'owner_only', 'pelanggan tidak bisa mengangkat dirinya jadi staff');
  perform pg_temp.err('update public.profiles set is_staff = false, role = ''admin''', 'permission denied', 'pelanggan tidak bisa mengubah perannya');
  perform pg_temp.login(own);
  perform pg_temp.err('select public.owner_set_staff(''tidakada@x.com'', true)', 'staff_not_found', 'email belum terdaftar');
  perform pg_temp.err('select public.owner_set_staff(''own@x.com'', false)', 'staff_is_owner', 'owner tidak bisa mencabut dirinya');
  perform public.owner_set_staff(' STAF@x.com ', true);
  perform pg_temp.ok((select count(*) from public.owner_list_staff() where email = 'staf@x.com' and not is_owner) = 1, 'staff ditambahkan');
  p1 := (public.admin_save_product(null, '{"name":"Kopi Admin","price":20000,"category":"kopi"}')).id;
  p2 := (public.admin_save_product(null, '{"name":"Croissant Admin","price":10000,"category":"makanan"}')).id;

  perform pg_temp.login(stf);
  perform pg_temp.err(format('select public.admin_save_product(%s, ''{"name":"Kopi Admin","price":1000,"category":"kopi"}'')', p1), 'owner_only', 'staff tidak bisa mengubah harga');
  perform pg_temp.err('select public.admin_save_product(null, ''{"name":"Menu Staff","price":1000,"category":"kopi"}'')', 'owner_only', 'staff tidak bisa menambah menu');
  perform pg_temp.err(format('select public.admin_set_product_flags(%s, true, true)', p1), 'owner_only', 'staff tidak bisa menyembunyikan menu');
  perform pg_temp.err('insert into public.promo_codes (code, description, kind, value) values (''GRATIS99'', ''x'', ''percent'', 90)', 'owner_only', 'staff tidak bisa membuat promo');
  perform pg_temp.err('update public.cafe_info set hours = ''[null,null,null,null,null,null,null]''', 'owner_only', 'staff tidak bisa mengubah jam buka');
  perform pg_temp.err('select public.admin_broadcast(''Halo semua'', ''isi pesan'')', 'owner_only', 'staff tidak bisa kirim promo');
  perform pg_temp.err('select * from public.owner_list_staff()', 'owner_only', 'staff tidak bisa melihat daftar staff');
  perform public.admin_set_product_flags(p1, false, false); perform public.admin_set_product_flags(p1, true, false);
  update public.cafe_info set delivery_paused = true; update public.cafe_info set delivery_paused = false;
  perform pg_temp.ok(true, 'staff bisa menandai habis dan menjeda antar');
  perform pg_temp.ok((select count(*) from public.audit_log) = 0, 'staff tidak bisa membaca audit log');

  -- racikan
  perform public.admin_set_option('susu:oat', false);
  perform pg_temp.login(a);
  t := format('[{"product_id":%s,"quantity":1,"options":["susu:oat"]}]', p1);
  perform pg_temp.err(format('select pg_temp.pesan(%L)', t), 'option_unavailable', 'oat habis: ditolak di semua minuman');
  perform pg_temp.err('select public.admin_set_option(''susu:oat'', true)', 'not_admin', 'pelanggan tidak bisa menyalakan racikan');
  perform pg_temp.login(stf); perform public.admin_set_option('susu:oat', true);

  -- kuota
  perform public.admin_set_stock(p2, 4);
  perform pg_temp.login(a);
  t := format('[{"product_id":%s,"quantity":3}]', p2);
  o := pg_temp.pesan(t::jsonb);
  perform pg_temp.ok((select stock_left from public.products where id = p2) = 1, 'kuota berkurang saat dipesan');
  perform pg_temp.err(format('select pg_temp.pesan(%L)', t), 'out_of_stock: Croissant Admin', 'melebihi kuota ditolak');
  perform pg_temp.ok((select stock_left from public.products where id = p2) = 1, 'pesanan gagal tidak mengurangi kuota');
  perform pg_temp.err(format('select public.admin_set_stock(%s, 99)', p2), 'not_admin', 'pelanggan tidak bisa mengubah kuota');
  perform public.customer_cancel_order(o.id);
  perform pg_temp.ok((select stock_left from public.products where id = p2) = 4, 'kuota kembali saat batal');
  perform pg_temp.login(stf); perform public.admin_set_stock(p2, null);
  perform pg_temp.err(format('select public.admin_set_stock(%s, -1)', p2), 'check constraint', 'kuota negatif ditolak');
  perform pg_temp.login(a); o := pg_temp.pesan(t::jsonb);
  perform pg_temp.ok(o.total = 30000, 'tanpa kuota = bebas');

  -- shift
  perform pg_temp.err(format('select public.open_shift(%L, 100000)', br), 'forbidden', 'pelanggan tidak bisa membuka shift');
  perform pg_temp.login(stf);
  perform public.open_shift(br, 200000);
  perform pg_temp.err(format('select public.open_shift(%L, 100000)', br), 'shift_open', 'satu shift berjalan per kafe');
  select * into s from public.my_shift(br); sid := s.id;
  perform pg_temp.ok(s.opened_name = 'Dina' and s.opening_cash = 200000, 'shift dibuka staff');
  perform pg_temp.selesai(o);
  perform pg_temp.login(a); o2 := pg_temp.pesan(format('[{"product_id":%s,"quantity":1}]', p1)::jsonb);
  perform pg_temp.login(stf); perform public.admin_transition_order(o2.id, 'new', 'rejected', 'Mesin rusak');
  perform pg_temp.err(format('select public.close_shift(%s, 200000, 999999)', sid), 'non_cash_too_big', 'nontunai melebihi penjualan');
  perform public.close_shift(sid, 215000, 10000, 'Serah terima ke Budi');
  perform pg_temp.err(format('select public.close_shift(%s, 1, 0)', sid), 'shift_closed', 'shift tidak bisa ditutup dua kali');
  perform pg_temp.ok((select count(*) from public.shifts) = 0, 'staff tidak melihat angka penjualan shift');
  perform pg_temp.login(own);
  select * into s from public.shifts where id = sid;
  -- Jam di dalam satu transaksi tidak bergerak, jadi pembatalan sebelum shift ikut terhitung (2, bukan 1).
  perform pg_temp.ok(s.sales = 30000 and s.expected_cash = 220000 and s.closing_cash = 215000 and s.done_count = 1 and s.stopped_count = 2, 'rekap owner: selisih kas -5.000');

  -- batas penglihatan staff
  perform pg_temp.root(); update public.orders set created_at = now() - interval '5 days' where id = o.id;
  perform pg_temp.login(stf);
  perform pg_temp.ok(not exists (select 1 from public.orders where id = o.id) and not exists (select 1 from public.order_items where order_id = o.id), 'staff tidak melihat pesanan selesai yang lama');
  perform pg_temp.login(own);
  perform pg_temp.ok(exists (select 1 from public.orders where id = o.id), 'owner tetap melihatnya');

  -- voucher kompensasi
  perform pg_temp.login(a); perform public.submit_complaint(br, 'tumpah', 'gelasnya bocor');
  perform pg_temp.login(stf); select id into c from public.complaints where user_id = a;
  perform pg_temp.err(format('select public.admin_reply_complaint(%s, ''maaf ya'', true)', c), 'owner_only', 'staff tidak bisa memberi voucher');
  perform public.admin_reply_complaint(c, 'Maaf ya, kami ganti.', false);
  perform pg_temp.login(a); perform public.submit_complaint(br, 'tumpah', 'tumpah lagi');
  perform pg_temp.login(own); select id into c from public.complaints where user_id = a and status = 'open';
  perform public.admin_reply_complaint(c, 'Maaf ya, ini vouchernya.', true);

  -- audit
  perform public.admin_save_product(p1, '{"name":"Kopi Admin","price":22000,"category":"kopi"}');
  perform pg_temp.ok((select before = '{"price":20000}' and after = '{"price":22000}' and actor_name = 'Bos' from public.audit_log where action = 'menu_changed' and target = 'Kopi Admin' order by id desc limit 1), 'audit: harga sebelum dan sesudah');
  perform pg_temp.ok((select reason = 'Mesin rusak' and actor_name = 'Dina' from public.audit_log where action = 'order_rejected' and target = o2.code), 'audit: tolak pesanan + alasan');
  perform pg_temp.ok((select count(*) from public.audit_log where action in ('staff_added', 'shift_closed', 'voucher_given', 'racikan_changed')) = 5, 'audit: staff, shift, voucher, racikan');
  perform pg_temp.ok(not exists (select 1 from public.audit_log where before ? 'stock_left' or after ? 'stock_left'), 'kuota tidak memenuhi audit log');
  perform pg_temp.err('delete from public.audit_log', 'permission denied', 'owner tidak bisa menghapus audit log');
  perform pg_temp.root();
  perform pg_temp.err('update public.audit_log set reason = ''x''', 'audit_immutable', 'audit log tidak bisa diubah siapa pun');

  -- cabut staff
  perform pg_temp.login(own); perform public.owner_set_staff('staf@x.com', false);
  perform pg_temp.login(stf);
  perform pg_temp.ok(not public.is_admin() and (select count(*) from public.orders) = 0, 'staff yang dicabut langsung kehilangan akses');
  raise notice '==================== SEMUA TES ADMIN LANJUTAN LULUS ====================';
end $$;
rollback;

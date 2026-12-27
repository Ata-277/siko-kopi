-- Tes tip, ulang tahun, check-in, foto, dan patungan. Semua perubahan dibatalkan (rollback) di akhir.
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
  a uuid := 'd2d2d2d2-0000-4000-8000-000000000001'; b uuid := 'd2d2d2d2-0000-4000-8000-000000000002';
  c uuid := 'd2d2d2d2-0000-4000-8000-000000000003'; adm uuid := 'd2d2d2d2-0000-4000-8000-000000000004';
  br uuid; p1 bigint; p2 bigint; o public.orders; g jsonb; gid uuid; n int; oi bigint; s record; t text;
  hari date := (now() at time zone 'Asia/Jakarta')::date;
begin
  insert into auth.users (id, email) values (a, 'pa@x.com'), (b, 'pb@x.com'), (c, 'pc@x.com'), (adm, 'padm@x.com');
  update public.profiles set role = 'admin' where id = adm;
  update public.profiles set nickname = 'Ani' where id = a; update public.profiles set nickname = 'Budi' where id = b;
  select id into br from public.branches where code = 'MLG-01';
  insert into public.admin_branches values (adm, br);
  update public.cafe_info set hours = (select jsonb_agg('{"open":"00:00","close":"00:00"}'::jsonb) from generate_series(1, 7)), is_paused = false, delivery_paused = false;
  perform pg_temp.login(adm);
  p1 := (public.admin_save_product(null, '{"name":"Kopi Patungan","price":20000,"category":"kopi"}')).id;
  p2 := (public.admin_save_product(null, '{"name":"Roti Patungan","price":10000,"category":"makanan"}')).id;
  perform pg_temp.root();
  create or replace function public.todays_promos() returns table (product_id bigint, promo_price integer) language sql stable security definer set search_path = '' as 'select 0::bigint, 0 where false';

  -- tip
  perform pg_temp.login(a);
  t := format('[{"product_id":%s,"quantity":1}]', p1);
  o := pg_temp.pesan(t::jsonb, '{"tip":5000,"tumbler":true}');
  perform pg_temp.ok(o.tip = 5000 and o.subtotal = 20000 and o.discount = 2000 and o.total = 23000, 'tip ditambahkan ke total, tidak ikut didiskon');
  perform pg_temp.err(format('select pg_temp.pesan(%L, ''{"tip":-5000}'')', t), 'invalid_tip', 'tip negatif ditolak');
  perform pg_temp.err(format('select pg_temp.pesan(%L, ''{"tip":9999999}'')', t), 'invalid_tip', 'tip berlebihan ditolak');
  o := pg_temp.pesan(t::jsonb);
  perform pg_temp.ok(o.tip = 0 and o.total = 20000, 'tanpa tip tetap normal');

  -- ulang tahun
  perform pg_temp.err('select public.set_birthday(2, 30)', 'birthday_invalid', 'tanggal 30 Februari ditolak');
  perform pg_temp.err('select public.set_birthday(null, 5)', 'birthday_invalid', 'tanggal kosong ditolak');
  perform public.set_birthday(extract(month from hari - 6)::int, extract(day from hari - 6)::int);
  perform pg_temp.err('select public.set_birthday(1, 1)', 'birthday_locked', 'tanggal lahir hanya bisa diisi sekali');
  perform public.my_daily(); perform public.my_daily();
  perform pg_temp.ok((select count(*) from public.vouchers where title = 'Kado ulang tahun') = 1, 'voucher ulang tahun sekali, sampai H+6');
  perform pg_temp.login(b);
  perform public.set_birthday(extract(month from hari - 7)::int, extract(day from hari - 7)::int);
  perform public.my_daily();
  perform pg_temp.ok((select count(*) from public.vouchers) = 0, 'H+7 sudah lewat');
  perform pg_temp.login(c);
  perform public.set_birthday(extract(month from hari + 1)::int, extract(day from hari + 1)::int);
  perform public.my_daily();
  perform pg_temp.ok((select count(*) from public.vouchers) = 0, 'sehari sebelum ulang tahun belum dapat');
  perform pg_temp.root(); update public.profiles set birthday = '02-29' where id = c; perform pg_temp.login(c);
  perform pg_temp.ok((select birthday from public.my_daily()) = '02-29', '29 Februari tidak bikin error');

  -- check-in
  perform pg_temp.login(a);
  select * into s from public.my_daily();
  perform pg_temp.ok(not s.checked_in and s.streak = 0, 'belum check-in');
  perform pg_temp.ok(public.daily_check_in() = 1 and public.daily_check_in() = 1, 'check-in dobel tidak menambah');
  perform pg_temp.root();
  delete from public.daily_checkins where user_id = a;
  insert into public.daily_checkins select a, hari - d, 7 - d from generate_series(1, 6) d;
  perform pg_temp.login(a);
  perform pg_temp.ok((select streak from public.my_daily()) = 6, 'streak kemarin masih dihitung');
  perform pg_temp.ok(public.daily_check_in() = 7, 'hari ke-7');
  perform public.daily_check_in();
  perform pg_temp.ok((select count(*) from public.vouchers where title = 'Bonus check-in 7 hari') = 1, '7 hari = satu voucher');
  perform pg_temp.root();
  delete from public.daily_checkins where user_id = a and day >= hari - 1;
  perform pg_temp.login(a);
  perform pg_temp.ok((select streak from public.my_daily()) = 0 and public.daily_check_in() = 1, 'bolong sehari = mulai lagi');
  perform pg_temp.err('select * from public.daily_checkins', 'permission denied', 'tabel check-in tertutup');

  -- foto ulasan & laporan
  o := pg_temp.pesan(t::jsonb); perform pg_temp.login(adm); perform pg_temp.selesai(o); perform pg_temp.login(a);
  select id into oi from public.order_items where order_id = o.id;
  perform pg_temp.err(format('select public.submit_review(%s, 5, ''{}'', null, %L)', oi, b || '/foto.jpg'), 'invalid_photo', 'foto dari folder orang lain ditolak');
  perform pg_temp.err(format('select public.submit_review(%s, 5, ''{}'', null, ''https://jahat.com/x.jpg'')', oi), 'invalid_photo', 'foto dari situs lain ditolak');
  perform public.submit_review(oi, 5, '{}', 'mantap', a || '/ulasan-1.jpg');
  perform pg_temp.login(null);
  perform pg_temp.ok((select photo from public.product_reviews(p1)) = a || '/ulasan-1.jpg', 'tamu melihat foto ulasan');
  perform pg_temp.login(b);
  perform pg_temp.err(format('select public.admin_remove_review_photo(%s)', oi), 'not_admin', 'pelanggan tidak bisa menghapus foto orang');
  perform pg_temp.login(adm); perform public.admin_remove_review_photo(oi);
  perform pg_temp.ok((select photo is null and comment = 'mantap' from public.reviews where order_item_id = oi), 'admin menghapus foto, ulasannya tetap');
  perform pg_temp.login(a);
  perform public.submit_complaint(br, 'tumpah', 'gelasnya bocor', null, a || '/laporan-1.png');
  insert into storage.objects (bucket_id, name) values ('laporan', a || '/laporan-1.png');
  perform pg_temp.err(format('insert into storage.objects (bucket_id, name) values (''laporan'', %L)', b || '/x.png'), 'row-level security', 'tidak bisa menulis di folder orang lain');
  perform pg_temp.login(b);
  perform pg_temp.ok((select count(*) from storage.objects where bucket_id = 'laporan') = 0 and (select count(*) from public.complaints) = 0, 'foto laporan orang lain tidak terlihat');
  perform pg_temp.login(adm);
  perform pg_temp.ok((select count(*) from storage.objects where bucket_id = 'laporan') = 1 and (select photo from public.complaints where user_id = a) is not null, 'admin melihat foto laporan');

  -- patungan
  perform pg_temp.login(a);
  perform public.create_group(br);
  perform pg_temp.err(format('select public.create_group(%L)', br), 'group_exists', 'satu patungan terbuka per orang');
  g := public.my_group(); gid := (g ->> 'id')::uuid;
  perform pg_temp.ok(length(g ->> 'code') = 6 and g -> 'members' -> 0 ->> 'name' = 'Ani' and jsonb_array_length(g -> 'items') = 0, 'grup dibuat, tuan rumah jadi anggota');
  perform pg_temp.err(format('select public.place_group_order(%L, ''takeaway'')', gid), 'invalid_items', 'grup kosong tidak bisa dipesan');
  perform pg_temp.login(b);
  perform pg_temp.ok(public.my_group() is null, 'orang luar tidak melihat grup');
  perform pg_temp.err(format('select public.add_group_items(%L, %L)', gid, t), 'group_not_found', 'orang luar tidak bisa menambah item');
  perform pg_temp.err('select public.join_group(''NGAWUR'')', 'group_not_found', 'kode salah');
  perform public.join_group(' ' || lower(g ->> 'code') || ' ');
  perform public.add_group_items(gid, format('[{"product_id":%s,"quantity":1,"note":"tanpa es"},{"product_id":%s,"quantity":2}]', p1, p2)::jsonb);
  perform pg_temp.err(format('select public.add_group_items(%L, ''[{"product_id":%s,"quantity":0}]'')', gid, p1), 'check constraint', 'jumlah nol ditolak');
  perform pg_temp.err(format('select public.add_group_items(%L, ''[{"product_id":%s,"quantity":1,"options":["palsu"]}]'')', gid, p1), 'option_unavailable', 'racikan palsu ditolak');
  perform pg_temp.err(format('select public.place_group_order(%L, ''takeaway'')', gid), 'group_host_only', 'hanya tuan rumah yang memesan');
  perform pg_temp.login(a);
  perform public.add_group_items(gid, t::jsonb);
  g := public.my_group();
  perform pg_temp.ok(jsonb_array_length(g -> 'items') = 3 and jsonb_array_length(g -> 'members') = 2, 'isi grup terlihat semua anggota');
  perform pg_temp.login(c);
  perform public.join_group(g ->> 'code');
  perform pg_temp.err(format('select public.remove_group_item(%s)', g -> 'items' -> 0 ->> 'id'), 'forbidden', 'anggota tidak bisa menghapus item orang');
  perform public.add_group_items(gid, t::jsonb);
  perform public.leave_group(gid);
  perform pg_temp.ok(public.my_group() is null, 'anggota bisa keluar');
  perform pg_temp.login(a);
  perform pg_temp.ok(jsonb_array_length(public.my_group() -> 'items') = 3, 'item anggota yang keluar ikut hilang');
  perform public.add_group_items(gid, t::jsonb);
  perform public.remove_group_item((public.my_group() -> 'items' -> 3 ->> 'id')::bigint);
  o := public.place_group_order(gid, 'dine_in', null, '{"tip":6000,"table_no":"M03"}');
  perform pg_temp.ok(o.subtotal = 60000 and o.total = 66000 and o.table_no = 'M03' and o.user_id = a, 'pesanan patungan: 40rb Budi + 20rb Ani + tip');
  perform pg_temp.ok((select string_agg(person || ':' || quantity, ',' order by id) from public.order_items where order_id = o.id) = 'Ani:1,Budi:1,Budi:2', 'nama pemesan tercatat per item');
  perform pg_temp.err(format('select public.add_group_items(%L, %L)', gid, t), 'group_closed', 'grup terkunci setelah dipesan');
  perform pg_temp.login(b);
  g := public.my_group();
  perform pg_temp.ok(g ->> 'status' = 'ordered' and g -> 'order' ->> 'code' = o.code and (g -> 'order' ->> 'total')::int = 66000, 'anggota melihat total pesanan');
  perform pg_temp.ok((select count(*) from public.orders) = 0, 'anggota tetap tidak bisa membuka pesanan tuan rumah');
  perform pg_temp.ok(exists (select 1 from public.notifications where kind = 'group' and screen = '/patungan'), 'anggota diberi tahu');
  perform pg_temp.err('select * from public.group_items', 'permission denied', 'tabel patungan tertutup');
end $$;

do $$
declare
  b uuid := 'd2d2d2d2-0000-4000-8000-000000000005'; c uuid := 'd2d2d2d2-0000-4000-8000-000000000006'; br uuid; g jsonb;
begin
  perform pg_temp.root();
  insert into auth.users (id, email) values (b, 'pe@x.com'), (c, 'pf@x.com');
  select id into br from public.branches where code = 'MLG-01';
  perform pg_temp.login(b); perform public.create_group(br); g := public.my_group();
  perform pg_temp.login(c); perform public.join_group(g ->> 'code');
  perform pg_temp.login(b); perform public.leave_group((g ->> 'id')::uuid);
  perform pg_temp.ok(public.my_group() is null, 'tuan rumah keluar = grup bubar');
  perform pg_temp.login(c);
  perform pg_temp.ok(public.my_group() is null and exists (select 1 from public.notifications where title = 'Patungan dibatalkan'), 'anggota diberi tahu grup bubar');
  perform pg_temp.root();
  delete from auth.users where id = b;
  perform pg_temp.ok(not exists (select 1 from public.group_orders where id = (g ->> 'id')::uuid), 'data patungan ikut terhapus bersama akun');
  raise notice '==================== SEMUA TES PATUNGAN LULUS ====================';
end $$;
rollback;

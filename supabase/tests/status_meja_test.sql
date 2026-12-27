-- Tes status meja dan reservasi per meja. Semua perubahan dibatalkan (rollback) di akhir.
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

do $$
declare
  a uuid := 'd1d1d1d1-0000-4000-8000-000000000001'; b uuid := 'd1d1d1d1-0000-4000-8000-000000000002'; adm uuid := 'd1d1d1d1-0000-4000-8000-000000000003';
  br uuid; item jsonb; o public.orders; o2 public.orders; q text; besok timestamptz := now() + interval '1 day';
  buka jsonb := (select jsonb_agg('{"open":"00:00","close":"00:00"}'::jsonb) from generate_series(1, 7));
begin
  select id into br from public.branches where code = 'MLG-01';
  insert into auth.users (id, email) values (a, 'ma@x.com'), (b, 'mb@x.com'), (adm, 'madm@x.com');
  update public.profiles set role = 'admin' where id = adm;
  insert into public.admin_branches (admin_id, branch_id) values (adm, br) on conflict do nothing;
  update public.cafe_info set hours = buka, is_paused = false where branch_id = br;
  update public.cafe_tables set state = 'free', held_by = null, held_until = null;
  delete from public.reservations;
  item := (select jsonb_build_array(jsonb_build_object('product_id', id, 'quantity', 1)) from public.products where is_available and not is_hidden order by id limit 1);
  q := format('select * from public.place_order(%L, ''dine_in'', %L, null, null, %L)', br, item, '{"table_no":"K01"}');

  perform pg_temp.login(null);
  perform pg_temp.ok((select count(*) from public.table_status(br)) = 13, 'tamu melihat 13 tempat');
  perform pg_temp.err(format('select public.claim_table(%L, ''K01'')', br), 'permission denied', 'tamu tidak bisa menahan meja');
  perform pg_temp.login(a);
  perform pg_temp.err('select * from public.cafe_tables', 'permission denied', 'isi tabel meja tidak bisa dibaca langsung');
  perform pg_temp.err(format('select public.take_table(%L, ''K01'', %L, true)', br, b), 'permission denied', 'tidak bisa mengambil meja atas nama orang lain');
  perform pg_temp.ok(public.claim_table(br, 'k-01') = 'K01', 'scan menahan meja');
  perform pg_temp.ok((select state = 'held' and mine from public.table_status(br) where code = 'K01'), 'milik sendiri terlihat ditahan');
  perform public.claim_table(br, 'K01');
  perform pg_temp.err(format('select public.claim_table(%L, ''99'')', br), 'table_unknown', 'meja asing ditolak');
  perform pg_temp.err(format('select public.claim_table(%L, ''MEETING'')', br), 'table_unknown', 'meeting room tidak bisa di-scan');

  perform pg_temp.login(b);
  perform pg_temp.ok((select state = 'held' and not mine from public.table_status(br) where code = 'K01'), 'orang lain melihat ditahan, bukan miliknya');
  perform pg_temp.err(format('select public.claim_table(%L, ''K01'')', br), 'table_taken', 'meja yang ditahan tidak bisa di-scan orang lain');
  perform pg_temp.err(q, 'table_taken', 'pesanan ke meja orang lain batal');
  perform pg_temp.err(format('select public.admin_set_table(%L, ''K01'', ''free'')', br), 'forbidden', 'pelanggan tidak bisa mengosongkan meja');
  perform pg_temp.err(format('select * from public.admin_tables(%L)', br), 'forbidden', 'pelanggan tidak bisa melihat siapa yang duduk');
  perform public.leave_table(br, 'K01');
  perform pg_temp.ok((select state from public.table_status(br) where code = 'K01') = 'held', 'orang lain tidak bisa melepas mejamu');

  perform pg_temp.root(); update public.cafe_tables set held_until = now() - interval '1 second' where code = 'K01';
  perform pg_temp.login(b);
  perform pg_temp.ok(public.claim_table(br, 'K01') = 'K01', 'lewat 15 menit meja lepas sendiri');
  perform public.claim_table(br, 'M01');
  perform pg_temp.ok((select string_agg(code, ',') from public.table_status(br) where mine) = 'M01', 'pindah meja melepas yang lama');

  perform pg_temp.login(a);
  execute format('select * from public.place_order(%L, ''dine_in'', %L, null, null, %L)', br, item, '{"table_no":" k01 "}') into o;
  perform pg_temp.ok(o.table_no = 'K01' and (select state = 'used' and mine from public.table_status(br) where code = 'K01'), 'pesanan membuat meja dipakai');
  execute q into o2;
  perform pg_temp.ok(o2.id is not null, 'pemakai meja bisa menambah pesanan');
  perform pg_temp.err(format('select public.leave_table(%L, ''K01'')', br), 'table_has_order', 'belum bisa selesai selagi pesanan dibuat');
  perform public.customer_cancel_order(o.id);
  perform pg_temp.ok((select state from public.table_status(br) where code = 'K01') = 'used', 'satu pesanan batal, meja tetap dipakai');
  select * into o2 from public.orders where user_id = a and status = 'new' limit 1;
  perform public.customer_cancel_order(o2.id);
  perform pg_temp.ok((select state from public.table_status(br) where code = 'K01') = 'free', 'semua pesanan batal, meja kosong lagi');

  execute q; select * into o from public.orders where user_id = a and status = 'new';
  perform pg_temp.login(adm);
  perform pg_temp.ok((select state = 'used' and active_orders = array[o.code] from public.admin_tables(br) where code = 'K01'), 'admin melihat pesanan aktif di mejanya');
  perform public.admin_transition_order(o.id, 'new', 'confirmed'); perform public.admin_transition_order(o.id, 'confirmed', 'preparing');
  perform public.admin_transition_order(o.id, 'preparing', 'ready'); perform public.admin_transition_order(o.id, 'ready', 'completed');
  perform pg_temp.ok((select state from public.admin_tables(br) where code = 'K01') = 'used', 'pesanan selesai, orangnya masih duduk');
  perform pg_temp.login(a); perform public.leave_table(br, 'K01');
  perform pg_temp.ok((select state from public.table_status(br) where code = 'K01') = 'dirty', 'selesai duduk, perlu dibersihkan');
  perform pg_temp.err(format('select public.claim_table(%L, ''K01'')', br), 'table_dirty', 'yang belum dibersihkan tidak bisa di-scan');
  perform pg_temp.root();
  perform pg_temp.ok(exists (select 1 from public.notifications where recipient_id = adm and kind = 'admin_table' and screen = '/admin/meja'), 'staff diberi tahu');
  perform pg_temp.login(adm); perform public.admin_set_table(br, 'K01', 'free');
  perform pg_temp.login(b); perform pg_temp.ok(public.claim_table(br, 'K01') = 'K01', 'dikosongkan staff, bisa di-scan lagi');
  perform pg_temp.login(adm); perform public.admin_set_table(br, 'OUT01', 'used');
  perform pg_temp.login(b); perform pg_temp.err(format('select public.claim_table(%L, ''OUT01'')', br), 'table_taken', 'tamu tanpa aplikasi: meja tetap terkunci');
  perform pg_temp.root(); update public.cafe_tables set since = now() - interval '13 hours' where code = 'OUT01';
  perform pg_temp.login(b); perform pg_temp.ok((select state from public.table_status(br) where code = 'OUT01') = 'free', 'lupa dikosongkan semalaman');

  -- Reservasi
  perform pg_temp.login(a);
  perform public.create_reservation(br, besok, 2, 'nongkrong', null, 'M03');
  perform public.create_reservation(br, besok, 6, 'acara');
  perform pg_temp.err(format('select public.create_reservation(%L, %L, 3, ''wfc'', null, ''M02'')', br, besok), 'table_too_small', 'orangnya melebihi kursi');
  perform pg_temp.login(b);
  perform pg_temp.err(format('select public.create_reservation(%L, %L, 2, ''wfc'', null, ''M03'')', br, besok + interval '119 minutes'), 'table_booked', 'jam yang bertabrakan ditolak');
  perform pg_temp.err(format('select public.create_reservation(%L, %L, 2, ''wfc'', null, ''M03'')', br, besok - interval '119 minutes'), 'table_booked', 'bertabrakan dari sisi sebelumnya');
  perform pg_temp.ok((select not available from public.reservation_tables(br, besok) where code = 'M03') and (select count(*) from public.reservation_tables(br, besok) where available) = 12, 'pilihan meja di jam itu');
  perform public.create_reservation(br, besok + interval '2 hours', 2, 'wfc', null, 'M03');
  perform pg_temp.ok(true, 'tepat 2 jam sesudahnya boleh');
  perform pg_temp.login(a); perform public.cancel_reservation((select id from public.reservations where table_code = 'M03'));
  perform pg_temp.login(b);
  perform pg_temp.ok((select available from public.reservation_tables(br, besok - interval '1 minute') where code = 'M03'), 'dibatalkan, jamnya lepas');

  -- Menjelang jamnya
  perform pg_temp.root();
  insert into public.reservations (user_id, branch_id, name, starts_at, pax, purpose, status, table_code) values (a, br, 'A', now() + interval '20 minutes', 2, 'wfc', 'confirmed', 'M02');
  insert into public.reservations (user_id, branch_id, name, starts_at, pax, purpose, status, table_code) values (a, br, 'A', now() + interval '2 hours', 2, 'wfc', 'confirmed', 'OUT02');
  perform pg_temp.login(b);
  perform pg_temp.err(format('select public.claim_table(%L, ''M02'')', br), 'table_reserved', '30 menit sebelumnya dijaga untuk pemesannya');
  perform pg_temp.ok((select state from public.table_status(br) where code = 'M02') = 'reserved', 'tampil sudah dipesan');
  perform pg_temp.ok((select state = 'free' and next_at is not null from public.table_status(br) where code = 'OUT02'), 'masih lama: boleh dipakai, jamnya diberitahukan');
  perform pg_temp.login(a);
  perform pg_temp.ok(public.claim_table(br, 'M02') = 'M02', 'pemesannya bisa scan');
end $$;
rollback;

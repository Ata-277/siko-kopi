-- Tes nama menu kembar. Semua perubahan dibatalkan (rollback) di akhir.
begin;
do $$
declare n text; v_id bigint; gagal boolean;
begin
  insert into public.products (name, price) values ('Uji Pandan Susu', 20000) returning id into v_id;
  foreach n in array array['uji pandan susu', 'Uji  Pandan   Susu', 'Uji Pandan-Susu', 'Susu Uji Pandan', 'UjiPandanSusu'] loop
    gagal := false;
    begin insert into public.products (name, price) values (n, 20000);
    exception when others then gagal := sqlerrm = 'duplicate_name'; end;
    if not gagal then raise exception 'GAGAL: % seharusnya ditolak', n; end if;
    raise notice 'lulus: % ditolak', n;
  end loop;
  insert into public.products (name, price) values ('Uji Pandan Susu Aren', 20000);
  update public.products set name = 'UJI Pandan Susu', price = 21000 where id = v_id;
  gagal := false;
  begin update public.products set name = 'Uji Pandan Susu Aren' where id = v_id;
  exception when others then gagal := sqlerrm = 'duplicate_name'; end;
  if not gagal then raise exception 'GAGAL: ganti nama jadi kembar'; end if;
  raise notice 'lulus: menu beda diterima, ganti nama jadi kembar ditolak';
end $$;
rollback;

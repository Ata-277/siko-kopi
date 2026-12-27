-- Nama menu kembar ditolak walaupun beda huruf besar, spasi, tanda baca, sambungan, atau urutan kata.
-- Jalankan sekali di Supabase SQL Editor. Aman kalau terjalankan dua kali. Menu yang sudah ada tidak diubah.
begin;

create or replace function public.menu_name_words(p_name text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_agg(w order by n), '{}')
  from regexp_split_to_table(lower(normalize(coalesce(p_name, ''), NFC)), '[^[:alnum:]]+') with ordinality as t (w, n)
  where w <> '';
$$;

-- Lewat trigger, jadi berlaku dari mana pun menunya disimpan.
create or replace function public.reject_duplicate_menu()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_words text[] := public.menu_name_words(new.name);
  v_sorted text[] := array(select w from unnest(v_words) w order by w collate "C");
begin
  -- Dua orang menyimpan nama yang sama bersamaan: yang kedua menunggu, lalu ditolak.
  perform pg_advisory_xact_lock(hashtext('menu_name'));
  if cardinality(v_words) > 0 and exists (
    select 1 from public.products p cross join lateral (select public.menu_name_words(p.name) as words) o
    where p.id is distinct from new.id
      and (array_to_string(o.words, '') = array_to_string(v_words, '')
        or array(select w from unnest(o.words) w order by w collate "C") = v_sorted)
  ) then
    raise exception 'duplicate_name';
  end if;
  return new;
end;
$$;
revoke execute on function public.menu_name_words(text), public.reject_duplicate_menu() from public, anon, authenticated;

drop trigger if exists reject_duplicate_menu_insert on public.products;
create trigger reject_duplicate_menu_insert before insert on public.products
  for each row execute function public.reject_duplicate_menu();
drop trigger if exists reject_duplicate_menu_update on public.products;
create trigger reject_duplicate_menu_update before update of name on public.products
  for each row when (old.name is distinct from new.name) execute function public.reject_duplicate_menu();

commit;

-- =====================================================================
-- Siko Kopi: admin menambah menu secara manual.
-- Jalankan SETELAH migrasi sebelumnya. Aman dijalankan ulang.
-- Kolom mengikuti menu yang sudah ada: nama, deskripsi, harga, foto, emoji.
-- =====================================================================
begin;

alter table public.products add column if not exists description text;
alter table public.products add column if not exists image text;
alter table public.products add column if not exists emoji text;
alter table public.products add column if not exists created_by uuid references auth.users (id);
alter table public.products add column if not exists created_at timestamptz not null default now();

-- id menu baru diambil otomatis, lanjut dari id terbesar yang sudah ada.
do $$
declare v_max bigint;
begin
  if (select column_default from information_schema.columns
      where table_schema = 'public' and table_name = 'products' and column_name = 'id') is null
     and pg_get_serial_sequence('public.products', 'id') is null then
    create sequence if not exists public.products_id_seq owned by public.products.id;
    alter table public.products alter column id set default nextval('public.products_id_seq');
  end if;
  select coalesce(max(id), 0) into v_max from public.products;
  perform setval(pg_get_serial_sequence('public.products', 'id'), greatest(v_max, 1), v_max > 0);
end $$;

-- Menu dibaca semua orang (policy baca yang lama tetap), ditulis hanya lewat fungsi admin.
revoke insert, update, delete on public.products from anon, authenticated;

create or replace function public.admin_add_product(
  p_name text,
  p_price integer,
  p_description text default null,
  p_image text default null,
  p_emoji text default null
)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_emoji text := nullif(btrim(coalesce(p_emoji, '')), '');
  v_image text := nullif(btrim(coalesce(p_image, '')), '');
  v_row public.products;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if char_length(v_name) not between 2 and 40 then
    raise exception 'invalid_name';
  end if;
  if exists (select 1 from public.products where lower(name) = lower(v_name)) then
    raise exception 'duplicate_name';
  end if;
  if p_price is null or p_price not between 1000 and 1000000 or p_price % 500 <> 0 then
    raise exception 'invalid_price';
  end if;
  if char_length(coalesce(v_desc, '')) > 140 then
    raise exception 'invalid_description';
  end if;
  if char_length(coalesce(v_emoji, '')) > 8 then
    raise exception 'invalid_emoji';
  end if;
  -- Foto hanya dari bucket menu milik proyek ini atau tautan https biasa.
  if v_image is not null and (v_image !~ '^https://' or char_length(v_image) > 500) then
    raise exception 'invalid_image';
  end if;

  insert into public.products (name, description, price, image, emoji, created_by)
  values (v_name, v_desc, p_price, v_image, v_emoji, auth.uid())
  returning * into v_row;
  return v_row;
end;
$$;

revoke execute on function public.admin_add_product(text, integer, text, text, text) from public, anon;
grant execute on function public.admin_add_product(text, integer, text, text, text) to authenticated;

-- ---------- Foto menu ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu', 'menu', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "menu_admin_insert" on storage.objects;
create policy "menu_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'menu' and public.is_admin());

commit;

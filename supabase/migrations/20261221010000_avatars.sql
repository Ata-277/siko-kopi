-- =====================================================================
-- Siko Kopi: foto profil. Jalankan SETELAH 20261221000000_admin_orders.sql.
-- Aman dijalankan ulang.
-- =====================================================================
begin;

alter table public.profiles add column if not exists avatar_url text;

-- Pengguna boleh mengubah nama & foto sendiri, TIDAK role.
grant update (full_name, nickname, avatar_url) on public.profiles to authenticated;

-- Validasi isi di server: nama dibatasi, foto hanya dari bucket avatars milik sendiri.
create or replace function public.validate_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.full_name := nullif(left(trim(coalesce(new.full_name, '')), 80), '');
  new.nickname := nullif(left(trim(coalesce(new.nickname, '')), 15), '');
  if new.avatar_url is not null
     and position('/storage/v1/object/public/avatars/' || new.id::text || '/' in new.avatar_url) = 0 then
    raise exception 'invalid_avatar_url';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_validate on public.profiles;
create trigger profiles_validate
  before update on public.profiles
  for each row execute function public.validate_profile_update();

-- Bucket publik untuk dibaca, maksimal 2 MB, hanya gambar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Tiap akun hanya boleh menulis di folder avatars/<id akunnya>/...
drop policy if exists avatars_insert_own on storage.objects;
create policy avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_update_own on storage.objects;
create policy avatars_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_delete_own on storage.objects;
create policy avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists avatars_read on storage.objects;
create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars');

commit;

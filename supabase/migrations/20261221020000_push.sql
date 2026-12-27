begin;

create extension if not exists pg_net with schema extensions;

create table if not exists public.push_tokens (
  token text primary key
);
alter table public.push_tokens add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.push_tokens add column if not exists platform text;
alter table public.push_tokens add column if not exists app_version text;
alter table public.push_tokens add column if not exists updated_at timestamptz not null default now();
create unique index if not exists push_tokens_token_key on public.push_tokens (token);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'push_tokens' loop
    execute format('drop policy %I on public.push_tokens', r.policyname);
  end loop;
end $$;
revoke all on public.push_tokens from anon, authenticated;

-- >>> LIVE [PUSH] fungsi simpan token
create or replace function public.register_push_token(p_token text, p_platform text default null, p_app_version text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$' then
    raise exception 'invalid_token';
  end if;
  insert into public.push_tokens (token, user_id, platform, app_version, updated_at)
  values (p_token, auth.uid(), left(p_platform, 20), left(p_app_version, 20), now())
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform,
        app_version = excluded.app_version, updated_at = now();
end;
$$;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

revoke execute on function public.register_push_token(text, text, text) from public, anon;
revoke execute on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

-- >>> LIVE [PUSH] server menyusun isi push: title, body, screen
create or replace function public.send_push_for_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_screen text;
  v_messages jsonb;
begin
  select o.code into v_code from public.orders o where o.id = new.order_id;
  v_screen := case
    when new.order_id is null then '/notifikasi'
    when new.kind like 'admin\_%' then '/admin/' || new.order_id
    else '/pesanan/' || v_code
  end;

  select jsonb_agg(jsonb_build_object(
           'to', t.token,
           'title', new.title,
           'body', new.body,
           'sound', 'default',
           'priority', 'high',
           'channelId', 'siko-pesanan',
           'data', jsonb_build_object('screen', v_screen, 'orderId', coalesce(new.order_id::text, ''), 'notificationId', new.id)
         ))
  into v_messages
  from public.push_tokens t
  where t.user_id = new.recipient_id;

  if v_messages is not null then
    -- >>> LIVE [PUSH] kirim push jarak jauh ke Expo
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_messages,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb
    );
  end if;
  return new;
exception when others then
  raise warning 'push gagal: %', sqlerrm;
  return new;
end;
$$;

revoke execute on function public.send_push_for_notification() from public, anon, authenticated;

drop trigger if exists notifications_send_push on public.notifications;
-- >>> LIVE [PUSH] pemicu: setiap ada baris baru di notifications
create trigger notifications_send_push
  after insert on public.notifications
  for each row execute function public.send_push_for_notification();

commit;

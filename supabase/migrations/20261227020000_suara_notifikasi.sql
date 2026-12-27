-- Push memakai suara dan getaran baru: channel pelanggan, staff, dan promo.
-- Jalankan di Supabase SQL Editor SETELAH APK baru terpasang; APK lama belum punya channel dan suaranya.
create or replace function public.send_push_for_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_screen text := coalesce(new.screen, case
    when new.order_id is null then '/notifikasi'
    when new.kind like 'admin\_%' then '/admin?bucket=new'
    else '/pesanan/' || (select o.code from public.orders o where o.id = new.order_id)
  end);
  v_messages jsonb;
begin
  select jsonb_agg(jsonb_build_object(
           'to', t.token, 'title', new.title, 'body', new.body, 'sound', 'notif_siko.wav', 'priority', 'high',
           'channelId', case when new.kind = 'promo' then 'siko-promo-2' when new.kind like 'admin\_%' then 'siko-staff-2' else 'siko-pesanan-2' end,
           'data', jsonb_build_object('screen', v_screen, 'orderId', coalesce(new.order_id::text, ''), 'notificationId', new.id)))
  into v_messages
  from public.push_tokens t where t.user_id = new.recipient_id;
  if v_messages is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := v_messages,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  end if;
  return new;
exception when others then
  raise warning 'push gagal: %', sqlerrm;
  return new;
end;
$$;

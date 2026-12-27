-- =====================================================================
-- Siko Kopi: pesanan otomatis lunas saat admin menandainya selesai.
-- Menggantikan tombol "Tandai lunas". Pembayaran tetap di kasir / ke kurir,
-- jadi pesanan yang baru masuk belum dianggap lunas. Aman dijalankan ulang.
-- =====================================================================
begin;

create or replace function public.mark_paid_on_complete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' and new.payment_status = 'unpaid' then
    new.payment_status := 'paid';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_paid_on_complete on public.orders;
create trigger orders_paid_on_complete
  before update of status on public.orders
  for each row execute function public.mark_paid_on_complete();

-- Pesanan lama yang sudah selesai ikut aturan yang sama (tombolnya sudah tidak ada).
update public.orders set payment_status = 'paid'
where status = 'completed' and payment_status = 'unpaid';

commit;

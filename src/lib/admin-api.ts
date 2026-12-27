import { RECENT_MS } from '@/lib/order-workflow';
import type { MenuOption } from '@/lib/racikan';
import { supabase } from '@/lib/supabase';

async function call<T = void>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// Angka di bar bawah: pesanan baru, serta laporan dan reservasi yang menunggu jawaban.
export async function fetchTodoCounts(): Promise<{ orders: number; cafe: number }> {
  const now = Date.now();
  const count = (table: string) => supabase.from(table).select('id', { count: 'exact', head: true });
  const [orders, complaints, reservations] = await Promise.all([
    // Batasnya sama dengan antrean bar: pesanan lama yang lupa ditutup tidak dihitung.
    count('orders').eq('status', 'new').gte('created_at', new Date(now - RECENT_MS).toISOString()),
    count('complaints').eq('status', 'open'),
    count('reservations').eq('status', 'pending').gt('starts_at', new Date(now).toISOString()),
  ]);
  return { orders: orders.count ?? 0, cafe: (complaints.count ?? 0) + (reservations.count ?? 0) };
}

// ---------- Stok cepat ----------
export type AdminOption = MenuOption & { is_active: boolean };
export async function fetchAllOptions(): Promise<AdminOption[]> {
  const { data, error } = await supabase.from('menu_options').select('*').order('sort');
  if (error) throw new Error(error.message);
  return data as AdminOption[];
}
export const setOptionActive = (key: string, active: boolean) => call('admin_set_option', { p_key: key, p_active: active });
// null = tidak dibatasi.
export const setStock = (id: number, left: number | null) => call('admin_set_stock', { p_id: id, p_left: left });

// ---------- Shift ----------
export interface OpenShift { id: number; opened_name: string; opened_at: string; opening_cash: number }
export interface ClosedShift extends OpenShift {
  closed_name: string | null;
  closed_at: string | null;
  closing_cash: number | null;
  non_cash: number | null;
  sales: number | null;
  discounts: number | null;
  tips: number | null;
  expected_cash: number | null;
  done_count: number | null;
  stopped_count: number | null;
  note: string | null;
}
export const fetchMyShift = async (branchId: string): Promise<OpenShift | null> => (await call<OpenShift[]>('my_shift', { p_branch_id: branchId }))[0] ?? null;
export const openShift = (branchId: string, cash: number) => call('open_shift', { p_branch_id: branchId, p_cash: cash });
export const closeShift = (id: number, closing: number, nonCash: number, note: string) =>
  call('close_shift', { p_id: id, p_closing: closing, p_non_cash: nonCash, p_note: note });
export async function fetchShifts(): Promise<ClosedShift[]> {
  const { data, error } = await supabase.from('shifts').select('*').order('opened_at', { ascending: false }).limit(60);
  if (error) throw new Error(error.message);
  return data as ClosedShift[];
}

// ---------- Akun staff ----------
export interface StaffAccount { id: string; name: string; email: string; is_owner: boolean }
export const fetchStaff = () => call<StaffAccount[]>('owner_list_staff');
export const setStaff = (email: string, on: boolean) => call('owner_set_staff', { p_email: email, p_on: on });

// ---------- Audit log ----------
export interface AuditEntry {
  id: number;
  created_at: string;
  actor_name: string;
  action: string;
  target: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string | null;
}
export async function fetchAudit(): Promise<AuditEntry[]> {
  const { data, error } = await supabase.from('audit_log').select('*').order('id', { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return data as AuditEntry[];
}

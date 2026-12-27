import { tableError } from '@/lib/cafe-map';
import { supabase } from '@/lib/supabase';

// Status meja dari database. Semua aturannya ada di fungsi database (migrasi status_meja); di sini hanya memanggil.
export type TableState = 'free' | 'held' | 'used' | 'dirty' | 'reserved';
export interface TableStatus {
  code: string;
  seats: number;
  is_room: boolean;
  state: TableState;
  mine: boolean;
  // Reservasi orang lain yang paling dekat, dalam 3 jam.
  next_at: string | null;
}
export interface AdminTable {
  code: string;
  seats: number;
  floor: number;
  is_room: boolean;
  state: TableState;
  who: string | null;
  since: string;
  held_until: string | null;
  active_orders: string[];
  next_at: string | null;
  next_name: string | null;
}
export interface BookableTable { code: string; seats: number; is_room: boolean; available: boolean }

// null = migrasinya belum dijalankan: aplikasi bekerja seperti sebelum ada status meja.
async function call<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error?.code === 'PGRST202') return null;
  if (error) throw new Error(error.message);
  return data as T;
}

export const fetchTableStatus = (branchId: string) => call<TableStatus[]>('table_status', { p_branch_id: branchId });
export const claimTable = (branchId: string, code: string) => call<string>('claim_table', { p_branch_id: branchId, p_code: code });
export const leaveTable = (branchId: string, code: string) => call<null>('leave_table', { p_branch_id: branchId, p_code: code });
export const fetchBookableTables = (branchId: string, startsAt: string) => call<BookableTable[]>('reservation_tables', { p_branch_id: branchId, p_starts_at: startsAt });
export const fetchAdminTables = (branchId: string) => call<AdminTable[]>('admin_tables', { p_branch_id: branchId });
export const setTable = (branchId: string, code: string, state: 'free' | 'used' | 'dirty') => call<null>('admin_set_table', { p_branch_id: branchId, p_code: code, p_state: state });

const REASON: Record<Exclude<TableState, 'free'>, string> = { held: 'table_taken', used: 'table_taken', dirty: 'table_dirty', reserved: 'table_reserved' };

// Dipakai scan, daftar meja, dan denah. Database yang memutuskan: dua orang mengambil meja yang sama, hanya satu yang dapat.
export async function takeTable(branchId: string | undefined, signedIn: boolean, table: string): Promise<{ code: string } | { error: string }> {
  try {
    if (branchId && signedIn) return { code: (await claimTable(branchId, table)) ?? table };
    if (branchId) {
      // Tamu belum bisa menahan meja; mejanya diambil saat dia masuk dan memesan.
      const list = await fetchTableStatus(branchId);
      const status = list?.find((s) => s.code === table && !s.is_room);
      if (list && !status) throw new Error('table_unknown');
      if (status && status.state !== 'free') throw new Error(REASON[status.state]);
    }
  } catch (e) {
    const error = tableError(e instanceof Error ? e.message : '');
    if (error) return { error };
    // Internet putus: nomornya tetap dibawa, dan dicek lagi saat pesanannya dikirim.
  }
  return { code: table };
}

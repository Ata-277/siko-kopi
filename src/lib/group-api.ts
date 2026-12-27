import type { Category } from '@/data/products';
import type { Fulfillment, OrderStatus } from '@/lib/order-workflow';
import type { Order, OrderExtra } from '@/lib/orders-api';
import { supabase } from '@/lib/supabase';

export interface GroupItem {
  id: number;
  user_id: string;
  product_id: number;
  name: string;
  category: Category;
  quantity: number;
  options: string[];
  note: string | null;
  unit_price: number;
  available: boolean;
}

export interface Group {
  id: string;
  code: string;
  status: 'open' | 'ordered';
  host_id: string;
  expires_at: string;
  order: { code: string; status: OrderStatus; fulfillment: Fulfillment; total: number; discount: number; tip: number } | null;
  members: { user_id: string; name: string }[];
  items: GroupItem[];
}

// Bagi total (sudah termasuk potongan dan tip) sesuai belanja tiap orang.
// Jumlahnya selalu pas; sisa pembulatan ditanggung payer.
export function splitBill(total: number, amounts: Record<string, number>, payer: string): Record<string, number> {
  const subtotal = Object.values(amounts).reduce((n, a) => n + a, 0);
  const share: Record<string, number> = {};
  let left = total;
  for (const [id, amount] of Object.entries(amounts)) {
    share[id] = subtotal > 0 ? Math.floor((total * amount) / subtotal) : 0;
    left -= share[id];
  }
  share[payer] = (share[payer] ?? 0) + left;
  return share;
}

export const amountsByMember = (group: Pick<Group, 'members' | 'items'>): Record<string, number> =>
  Object.fromEntries(group.members.map((m) => [m.user_id, group.items.filter((i) => i.user_id === m.user_id).reduce((n, i) => n + i.unit_price * i.quantity, 0)]));

async function call<T = void>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const fetchGroup = () => call<Group | null>('my_group');
export const createGroup = (branchId: string) => call('create_group', { p_branch_id: branchId });
export const joinGroup = (code: string) => call('join_group', { p_code: code });
export const leaveGroup = (id: string) => call('leave_group', { p_group: id });
export const removeGroupItem = (id: number) => call('remove_group_item', { p_id: id });
export const addGroupItems = (id: string, items: { productId: number; quantity: number; options: string[]; note: string }[]) =>
  call('add_group_items', { p_group: id, p_items: items.map((i) => ({ product_id: i.productId, quantity: i.quantity, options: i.options, note: i.note })) });
export const placeGroupOrder = (id: string, fulfillment: Fulfillment, address: string | null, extra: OrderExtra) =>
  call<Order>('place_group_order', { p_group: id, p_fulfillment: fulfillment, p_delivery_address: address, p_extra: extra });

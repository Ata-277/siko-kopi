import type { RealtimeChannel } from '@supabase/supabase-js';

import { Fulfillment, OrderStatus, PaymentStatus } from '@/lib/order-workflow';
import { supabase } from '@/lib/supabase';

// Semua penulisan pesanan lewat fungsi database (RPC) yang memvalidasi izin di server.

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string | null;
}

export interface OrderItem {
  id: number;
  product_id: number | null;
  product_name: string;
  unit_price: number;
  quantity: number;
  customization: Record<string, string>;
  options?: string[];
  // Nama pemesan, hanya pada pesanan patungan.
  person?: string | null;
}

export interface Order {
  id: number;
  code: string;
  user_id: string | null;
  branch_id: string;
  fulfillment: Fulfillment;
  status: OrderStatus;
  payment_status: PaymentStatus;
  customer_name: string | null;
  delivery_address: string | null;
  note: string | null;
  summary: string;
  total: number;
  created_at: string;
  updated_at: string;
  acknowledged_at: string | null;
  pickup_at?: string | null;
  table_no?: string | null;
  queue_no?: number | null;
  tumbler?: boolean;
  no_straw?: boolean;
  subtotal?: number | null;
  discount?: number;
  discount_label?: string | null;
  tip?: number;
  branch?: { name: string; code: string } | null;
  items?: OrderItem[];
}

export interface StatusHistory {
  id: number;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor_role: 'customer' | 'admin' | null;
  action: string;
  details: { reason?: string } & Record<string, unknown>;
  created_at: string;
}

export interface AppNotification {
  id: number;
  order_id: number | null;
  kind: string;
  title: string;
  body: string;
  status: OrderStatus | null;
  created_at: string;
  read_at: string | null;
  screen?: string | null;
  order?: { code: string } | null;
}

const ORDER_SELECT =
  '*, branch:branches(name, code), items:order_items(*)';

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export async function fetchBranches(): Promise<Branch[]> {
  return unwrap(await supabase.from('branches').select('id, code, name, address').eq('is_active', true).order('name'));
}

export interface PlaceOrderInput {
  branchId: string;
  fulfillment: Fulfillment;
  items: { productId: number; quantity: number; options: string[]; note: string }[];
  deliveryAddress?: string;
  note?: string;
  extra?: OrderExtra;
}

export interface OrderExtra {
  pickup_at?: string;
  table_no?: string;
  voucher_id?: string;
  promo_code?: string;
  tumbler?: true;
  no_straw?: true;
  tip?: number;
}

export async function placeOrder(input: PlaceOrderInput): Promise<Order> {
  return unwrap(
    await supabase.rpc('place_order', {
      p_branch_id: input.branchId,
      p_fulfillment: input.fulfillment,
      p_items: input.items.map((i) => ({ product_id: i.productId, quantity: i.quantity, options: i.options, note: i.note })),
      p_delivery_address: input.deliveryAddress ?? null,
      p_note: input.note ?? null,
      // Dikirim hanya kalau ada isinya: database tanpa fitur kafe lengkap belum mengenal parameter ini.
      ...(input.extra && Object.keys(input.extra).length > 0 ? { p_extra: input.extra } : {}),
    })
  );
}

export async function fetchMyOrders(userId: string): Promise<Order[]> {
  return unwrap(await supabase.from('orders').select(ORDER_SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(50)) as unknown as Order[];
}

export async function fetchOrderByCode(code: string): Promise<Order | null> {
  const rows = unwrap(await supabase.from('orders').select(ORDER_SELECT).eq('code', code).limit(1)) as unknown as Order[];
  return rows[0] ?? null;
}

export async function fetchOrderById(id: number): Promise<Order | null> {
  const rows = unwrap(await supabase.from('orders').select(ORDER_SELECT).eq('id', id).limit(1)) as unknown as Order[];
  return rows[0] ?? null;
}

export async function fetchHistory(orderId: number): Promise<StatusHistory[]> {
  return unwrap(
    await supabase
      .from('order_status_history')
      .select('id, from_status, to_status, actor_role, action, details, created_at')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true })
  );
}

// Admin: RLS di server hanya mengembalikan pesanan cabang yang diizinkan.
export async function fetchBranchOrders(sinceDays = 7, limit = 200): Promise<Order[]> {
  const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000).toISOString();
  return unwrap(
    await supabase.from('orders').select(ORDER_SELECT).gte('created_at', since).order('created_at', { ascending: false }).limit(limit)
  ) as unknown as Order[];
}

export async function cancelMyOrder(orderId: number): Promise<Order> {
  return unwrap(await supabase.rpc('customer_cancel_order', { p_order_id: orderId }));
}

export async function adminTransition(orderId: number, expected: OrderStatus, to: OrderStatus, reason?: string): Promise<Order> {
  return unwrap(
    await supabase.rpc('admin_transition_order', {
      p_order_id: orderId,
      p_expected_status: expected,
      p_to: to,
      p_reason: reason ?? null,
    })
  );
}

export async function adminAcknowledge(orderId: number): Promise<void> {
  unwrap(await supabase.rpc('admin_acknowledge_order', { p_order_id: orderId }));
}

export async function fetchNotifications(): Promise<AppNotification[]> {
  return unwrap(
    await supabase
      .from('notifications')
      .select('*, order:orders(code)')
      .order('created_at', { ascending: false })
      .limit(50)
  ) as unknown as AppNotification[];
}

export async function markNotificationsRead(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  unwrap(await supabase.rpc('mark_notifications_read', { p_ids: ids }));
}

// supabase.channel(nama) mengembalikan channel yang sudah ada jika namanya sama, dan .on() setelah
// subscribe() melempar error. Tiap pelanggan (hook global, kotak masuk, layar) diberi nama unik.
let channelSeq = 0;
const uniqueName = (base: string) => `${base}-${++channelSeq}-${Math.random().toString(36).slice(2, 8)}`;

// Realtime: Supabase menerapkan RLS, jadi tiap akun hanya menerima barisnya sendiri.
export function subscribeNotifications(userId: string, onInsert: (n: AppNotification) => void): RealtimeChannel {
  return supabase
    .channel(uniqueName(`notif-${userId}`))
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${userId}` },
      (payload) => onInsert(payload.new as AppNotification)
    )
    .subscribe();
}

export function subscribeOrders(key: string, onChange: () => void, filter?: string, onStatus?: (connected: boolean) => void): RealtimeChannel {
  return supabase
    .channel(uniqueName(`orders-${key}`))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', ...(filter ? { filter } : {}) }, () => onChange())
    .subscribe((status) => onStatus?.(status === 'SUBSCRIBED'));
}

export function unsubscribe(channel: RealtimeChannel | null) {
  if (channel) supabase.removeChannel(channel).catch(() => {});
}

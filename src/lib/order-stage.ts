export type OrderStage = 'received' | 'brewing' | 'ready' | 'cancelled';

export interface StageInput {
  status: 'active' | 'cancelled';
  createdAt: number;
  brewAt: number;
  readyAt: number;
}

export interface StageInfo {
  stage: OrderStage;
  stepIndex: number;
  secondsToNext: number;
  progress: number;
}

export function getOrderStage(order: StageInput, now: number): StageInfo {
  if (order.status === 'cancelled') {
    return { stage: 'cancelled', stepIndex: -1, secondsToNext: 0, progress: 0 };
  }
  const stepIndex = now >= order.readyAt ? 2 : now >= order.brewAt ? 1 : 0;
  const nextAt = stepIndex === 0 ? order.brewAt : order.readyAt;
  const total = Math.max(1, order.readyAt - order.createdAt);
  return {
    stage: stepIndex === 2 ? 'ready' : stepIndex === 1 ? 'brewing' : 'received',
    stepIndex,
    secondsToNext: stepIndex === 2 ? 0 : Math.max(0, Math.ceil((nextAt - now) / 1000)),
    progress: Math.min(1, Math.max(0, (now - order.createdAt) / total)),
  };
}

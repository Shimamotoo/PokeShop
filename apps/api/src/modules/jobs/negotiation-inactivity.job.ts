import {
  NEGOTIATION_INACTIVITY_TIMEOUT_MS,
  NEGOTIATION_INACTIVITY_WARNING_MESSAGE,
  NEGOTIATION_INACTIVITY_WARNING_MS,
} from '@pokeshop/shared';
import type {
  Clock,
  NegotiationInactivityRepository,
} from '../orders/orders.repository.js';

export type { NegotiationInactivityRepository };

export type NegotiationInactivityAction = 'NONE' | 'WARN' | 'EXPIRE';

export type EvaluateNegotiationInactivityInput = {
  lastMessageAt: Date;
  lastWarningSentAt: Date | null;
  now: Date;
};

export type ProcessInactiveNegotiationsResult = {
  checkedAt: string;
  warningCutoffAt: string;
  timeoutCutoffAt: string;
  warnedCount: number;
  warnedOrderIds: string[];
  expiredCount: number;
  expiredOrderIds: string[];
};

export function evaluateNegotiationInactivity(
  input: EvaluateNegotiationInactivityInput
): NegotiationInactivityAction {

  const { lastMessageAt, lastWarningSentAt, now } = input;
  const elapsedMs = now.getTime() - lastMessageAt.getTime();

  if (elapsedMs >= NEGOTIATION_INACTIVITY_TIMEOUT_MS) {
    return "EXPIRE"
  }
  if (elapsedMs < NEGOTIATION_INACTIVITY_WARNING_MS) {
    return 'NONE';
  }
  if (lastWarningSentAt === null) {
    return "WARN"
  }

  if (lastWarningSentAt !== null) {
    const last_waring = lastWarningSentAt.getTime();
    const last_message = lastMessageAt.getTime();

    if (last_waring >= last_message) {
      return "NONE"
    } else {
      return "WARN"
    }
  }

  return "NONE"
}

export async function processInactiveNegotiations(
  repository: NegotiationInactivityRepository,
  clock: Clock = () => new Date()
): Promise<ProcessInactiveNegotiationsResult> {
  const now = clock();
  const warningCutoffDate = new Date(
    now.getTime() - NEGOTIATION_INACTIVITY_WARNING_MS
  );
  const timeoutCutoffDate = new Date(
    now.getTime() - NEGOTIATION_INACTIVITY_TIMEOUT_MS
  );

  const candidates = await repository.findOpenNegotiationsForInactivityCheck();
  const warnedOrderIds: string[] = [];
  const expiredOrderIds: string[] = [];

  for (const candidate of candidates) {
    const action = evaluateNegotiationInactivity({
      lastMessageAt: candidate.lastMessageAt,
      lastWarningSentAt: candidate.lastWarningSentAt,
      now,
    });

    if (action === 'EXPIRE') {
      const expired = await repository.expireInactiveNegotiationAtomically({
        orderId: candidate.orderId,
        timeoutCutoffDate,
        now,
      });
      if (expired) {
        expiredOrderIds.push(candidate.orderId);
      }
      continue;
    }

    if (action === 'WARN') {
      const warned = await repository.sendInactivityWarningAtomically({
        orderId: candidate.orderId,
        warningCutoffDate,
        timeoutCutoffDate,
        message: NEGOTIATION_INACTIVITY_WARNING_MESSAGE,
        now,
      });
      if (warned) {
        warnedOrderIds.push(candidate.orderId);
      }
    }
  }

  return {
    checkedAt: now.toISOString(),
    warningCutoffAt: warningCutoffDate.toISOString(),
    timeoutCutoffAt: timeoutCutoffDate.toISOString(),
    warnedCount: warnedOrderIds.length,
    warnedOrderIds,
    expiredCount: expiredOrderIds.length,
    expiredOrderIds,
  };
}

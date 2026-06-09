import { SpamSignal } from '../scoring/spam-signals';

/** Single internal event name the SSE ledger streams. */
export const LEDGER_EVENT = 'cull.ledger';

/**
 * Cull lifecycle events broadcast on the ledger. The apply.* shapes are emitted
 * verbatim by the apply worker (bridged from its JSONL stdout), so they line up
 * with `ApplyEvent`.
 */
export type LedgerEvent =
  | { event: 'scan.created'; scanId: string; candidateCount: number }
  | { event: 'decision.recorded'; scanId: string; updated: number }
  | { event: 'apply.started'; scanId: string }
  | { event: 'apply.candidate'; scanId: string; candidateId: string; ok: boolean; applyError?: string }
  | { event: 'apply.finished'; scanId: string; status: string; appliedCount: number }
  | {
      event: 'criteria.updated';
      criteriaVersion: number | null;
      threshold: number | null;
      signals: SpamSignal[];
    };

/**
 * Progress events emitted by the apply worker. In the subprocess runner these
 * are serialized as JSONL on the worker's stdout and parsed back by the parent
 * (the only way per-candidate progress crosses the process boundary); the SSE
 * ledger then re-broadcasts them.
 */
export type ApplyEvent =
  | { event: 'apply.started'; scanId: string }
  | {
      event: 'apply.candidate';
      scanId: string;
      candidateId: string;
      ok: boolean;
      applyError?: string;
    }
  | {
      event: 'apply.finished';
      scanId: string;
      status: string;
      appliedCount: number;
    };

export type ApplyEventSink = (event: ApplyEvent) => void;

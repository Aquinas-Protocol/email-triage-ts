// Mirrors the backend domain shapes verbatim (src/cull/cull.types.ts +
// src/cull/ledger.events.ts) so the client can't silently drift. NOTE: there is
// deliberately NO score/confidence and NO size field — the backend has neither.

export type ScanStatus = 'pending' | 'reviewing' | 'applying' | 'applied' | 'failed' | 'expired';

export type Decision = 'pending' | 'approve' | 'reject';

export interface ScanSummary {
  scanId: string;
  status: ScanStatus;
  startedAt: string;
  candidateCount: number;
}

export interface CullScan {
  scanId: string;
  status: ScanStatus;
  startedAt: string;
  completedAt: string | null;
  cronJobId: string | null;
  candidateCount: number;
  appliedCount: number;
  criteriaVersion: number | null;
  criteriaHash: string | null;
  queryUsed: string | null;
  scannedCount: number | null;
  warnings: string[];
  applySummary: string | null;
}

export interface CullCandidate {
  scanId: string;
  candidateId: string;
  ordinal: number;
  threadIdOpaque: string;
  subject: string | null;
  fromAddr: string | null;
  snippet: string | null;
  lastDate: string | null;
  messageCount: number | null;
  matchReason: string | null;
  decision: Decision;
  decidedAt: string | null;
  appliedAt: string | null;
  applyError: string | null;
}

export interface SaveScanResult {
  scanId: string;
  stored: number;
  droppedCap: number;
  droppedDuplicate: number;
  rejectedToken: number;
}

export interface CriteriaDoc {
  path: string;
  content: string;
}

export interface DecisionInput {
  candidateId: string;
  decision: Decision;
}

export type LedgerEvent =
  | { event: 'scan.created'; scanId: string; candidateCount: number }
  | { event: 'decision.recorded'; scanId: string; updated: number }
  | { event: 'apply.started'; scanId: string }
  | { event: 'apply.candidate'; scanId: string; candidateId: string; ok: boolean; applyError?: string }
  | { event: 'apply.finished'; scanId: string; status: string; appliedCount: number };

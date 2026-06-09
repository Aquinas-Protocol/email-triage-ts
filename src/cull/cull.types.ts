export type ScanStatus =
  | 'pending'
  | 'reviewing'
  | 'applying'
  | 'applied'
  | 'failed'
  | 'expired';

export type Decision = 'pending' | 'approve' | 'reject';

/** One Curator scan (the META item). */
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
  /** The cull-threshold in force at scan time (audit of what produced these candidates). */
  cullThreshold: number | null;
  queryUsed: string | null;
  scannedCount: number | null;
  /** Scan-time breadcrumbs (cap_exceeded, dedup, rejected_unsigned). */
  warnings: string[];
  /** Set at finalize — separate from warnings so neither clobbers the other. */
  applySummary: string | null;
}

/** One flagged thread (a CAND# item). */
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
  spamScore: number | null;
  spamReasons: string[] | null;
  decision: Decision;
  decidedAt: string | null;
  appliedAt: string | null;
  applyError: string | null;
}

/** A candidate as proposed by the scanner, before validation/persistence. */
export interface ProposedCandidate {
  threadIdOpaque: string;
  subject?: string;
  fromAddr?: string;
  snippet?: string;
  lastDate?: string;
  messageCount?: number;
  matchReason?: string;
  spamScore?: number;
  spamReasons?: string[];
}

/** Lightweight list-view row, served from the right-sized GSI1 projection. */
export interface ScanSummary {
  scanId: string;
  status: ScanStatus;
  startedAt: string;
  candidateCount: number;
}

import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v7 as uuidv7 } from 'uuid';
import { ApplyRunner } from '../apply/apply-runner';
import { Clock } from '../common/clock';
import { CriteriaService, CriteriaSnapshot } from '../criteria/criteria.service';
import { decodeThreadId } from '../tokens/thread-token';
import { LEDGER_EVENT } from './ledger.events';
import {
  CANDIDATES_PER_SCAN_MAX,
  FROM_ADDR_MAX,
  MATCH_REASON_MAX,
  QUERY_USED_MAX,
  SNIPPET_MAX,
  SPAM_REASON_MAX,
  SPAM_REASONS_MAX,
  STALE_SCAN_HOURS,
  SUBJECT_MAX,
} from './cull.constants';
import { ScanConflictError, ScanNotFoundError } from './cull.errors';
import { candidateIdFor } from './cull.keys';
import { EmailCullRepository } from './email-cull.repository';
import { CullCandidate, CullScan, Decision, ProposedCandidate, ScanSummary } from './cull.types';

export interface SaveScanInput {
  candidates: ProposedCandidate[];
  queryUsed?: string;
  scannedCount?: number;
  cronJobId?: string;
}

export interface SaveScanResult {
  scanId: string;
  stored: number;
  droppedCap: number;
  droppedDuplicate: number;
  rejectedToken: number;
}

export interface DecisionInput {
  candidateId: string;
  decision: Decision;
}

/**
 * Orchestrates the cull workflow: validates/dedups/caps proposed candidates,
 * snapshots the criteria audit fields, and drives the state machine. Maps
 * repository condition failures to HTTP semantics for the controller.
 */
@Injectable()
export class EmailCullService {
  constructor(
    private readonly repo: EmailCullRepository,
    private readonly criteria: CriteriaService,
    private readonly clock: Clock,
    private readonly tokenSecret: string,
    private readonly applyRunner?: ApplyRunner,
    private readonly emitter?: EventEmitter2,
  ) {}

  async saveScan(input: SaveScanInput): Promise<SaveScanResult> {
    const now = this.clock.now().toISOString();
    // Opportunistic sweep: at most one pending/reviewing scan older than the
    // stale window survives. (Phase 2 moves this to an EventBridge schedule.)
    await this.expireStale();

    const { kept, droppedCap, droppedDuplicate, rejectedToken } = this.validate(input.candidates);

    const warnings: string[] = [];
    if (droppedCap) warnings.push(`cap_exceeded(${droppedCap})`);
    if (rejectedToken) warnings.push(`rejected_unsigned(${rejectedToken})`);
    if (droppedDuplicate) warnings.push(`dedup(${droppedDuplicate})`);

    const { criteriaHash, criteriaVersion, cullThreshold } = this.criteria.snapshot();
    const scanId = uuidv7();

    const candidates: CullCandidate[] = kept.map((c, ordinal) => ({
      scanId,
      candidateId: candidateIdFor(c.threadIdOpaque),
      ordinal,
      threadIdOpaque: c.threadIdOpaque,
      subject: truncate(c.subject, SUBJECT_MAX),
      fromAddr: truncate(c.fromAddr, FROM_ADDR_MAX),
      snippet: truncate(c.snippet, SNIPPET_MAX),
      lastDate: c.lastDate ?? null,
      messageCount: c.messageCount ?? null,
      matchReason: truncate(c.matchReason, MATCH_REASON_MAX),
      spamScore: c.spamScore ?? null,
      spamReasons: cleanReasons(c.spamReasons),
      decision: 'pending',
      decidedAt: null,
      appliedAt: null,
      applyError: null,
    }));

    // Zero kept candidates: a complete decision pass with nothing to trash —
    // finalize immediately as 'applied', matching the upstream store.
    const scan: CullScan = {
      scanId,
      status: kept.length ? 'pending' : 'applied',
      startedAt: now,
      completedAt: kept.length ? null : now,
      cronJobId: input.cronJobId ?? null,
      candidateCount: kept.length,
      appliedCount: 0,
      criteriaVersion,
      criteriaHash,
      cullThreshold,
      queryUsed: truncate(input.queryUsed, QUERY_USED_MAX),
      scannedCount: input.scannedCount ?? null,
      warnings,
      applySummary: null,
    };

    await this.repo.putScanWithCandidates(scan, candidates);
    this.emitter?.emit(LEDGER_EVENT, { event: 'scan.created', scanId, candidateCount: kept.length });
    return { scanId, stored: kept.length, droppedCap, droppedDuplicate, rejectedToken };
  }

  /**
   * Validate signed-token format, then dedup and cap. Each candidate's token
   * MUST decode as a *signed* token — an unsigned id can never enter a path that
   * can mutate Gmail. Duplicates (same token) are dropped silently.
   */
  private validate(raw: ProposedCandidate[]): {
    kept: ProposedCandidate[];
    droppedCap: number;
    droppedDuplicate: number;
    rejectedToken: number;
  } {
    const seen = new Set<string>();
    const validated: ProposedCandidate[] = [];
    let rejectedToken = 0;
    let droppedDuplicate = 0;

    for (const c of raw) {
      const token = c?.threadIdOpaque;
      if (typeof token !== 'string' || !token) {
        rejectedToken++;
        continue;
      }
      try {
        decodeThreadId(token, { secret: this.tokenSecret, requireSigned: true });
      } catch {
        rejectedToken++;
        continue;
      }
      if (seen.has(token)) {
        droppedDuplicate++;
        continue;
      }
      seen.add(token);
      validated.push(c);
    }

    const droppedCap = Math.max(0, validated.length - CANDIDATES_PER_SCAN_MAX);
    return {
      kept: validated.slice(0, CANDIDATES_PER_SCAN_MAX),
      droppedCap,
      droppedDuplicate,
      rejectedToken,
    };
  }

  // ------------------------------ state machine -----------------------------

  /**
   * Record per-candidate decisions and promote pending -> reviewing on the first
   * one. Refuses (409) unless the scan is pending or reviewing; unknown candidate
   * ids are skipped (counted ignored), mirroring the upstream store.
   */
  async setDecisions(
    scanId: string,
    decisions: DecisionInput[],
  ): Promise<{ updated: number; ignored: number }> {
    const now = this.clock.now().toISOString();
    const scan = await this.repo.getScan(scanId);
    if (!scan) throw new ScanNotFoundError(scanId);
    if (scan.status !== 'pending' && scan.status !== 'reviewing') {
      throw new ScanConflictError(
        `scan ${scanId} is ${scan.status}; decisions are allowed only while pending or reviewing`,
      );
    }

    let updated = 0;
    let ignored = 0;
    for (const d of decisions) {
      if (!d || (d.decision !== 'approve' && d.decision !== 'reject' && d.decision !== 'pending')) {
        ignored++;
        continue;
      }
      if (await this.repo.updateCandidateDecision(scanId, d.candidateId, d.decision, now)) {
        updated++;
      } else {
        ignored++;
      }
    }

    // First-decision promote. A CCF here can only mean "already reviewing" — the
    // guard above excluded every other state — so it is provably benign.
    if (updated && scan.status === 'pending') {
      await this.repo.promoteToReviewing(scanId);
    }
    if (updated) {
      this.emitter?.emit(LEDGER_EVENT, { event: 'decision.recorded', scanId, updated });
    }
    return { updated, ignored };
  }

  /** Stream a criteria.updated event so the dashboard ledger reflects cull-flag edits. */
  emitCriteriaUpdated(snapshot: CriteriaSnapshot): void {
    this.emitter?.emit(LEDGER_EVENT, {
      event: 'criteria.updated',
      criteriaVersion: snapshot.criteriaVersion,
      threshold: snapshot.cullThreshold,
      signals: snapshot.cullSignals,
    });
  }

  /** Atomic reviewing -> applying. Returns false (caller -> 409) from any other state. */
  transitionToApplying(scanId: string): Promise<boolean> {
    return this.repo.transitionToApplying(scanId);
  }

  /** User dismiss: pending|reviewing -> expired. */
  dismiss(scanId: string): Promise<boolean> {
    return this.repo.dismissScan(scanId, this.clock.now().toISOString());
  }

  /** Expire pending/reviewing scans older than the stale window. */
  async expireStale(): Promise<number> {
    const now = this.clock.now();
    const cutoff = new Date(now.getTime() - STALE_SCAN_HOURS * 3_600_000).toISOString();
    return this.repo.expireStaleScans(cutoff, now.toISOString());
  }

  /**
   * Apply a reviewed scan: CAS reviewing -> applying, run the (out-of-process)
   * worker, then reconcile. Reconcile runs on EVERY exit — including a
   * timeout-kill — so a scan never dangles in `applying`.
   */
  async apply(scanId: string): Promise<CullScan> {
    if (!this.applyRunner) throw new Error('apply runner not configured');
    if (!(await this.repo.transitionToApplying(scanId))) {
      throw new ScanConflictError(`scan ${scanId} is not reviewing; cannot apply`);
    }
    try {
      await this.applyRunner.run(scanId);
    } finally {
      await this.reconcile(scanId);
    }
    return (await this.repo.getScan(scanId))!;
  }

  /**
   * Post-mortem: if the worker exited without finalizing (scan still applying),
   * settle it — revert to reviewing when nothing was touched, else finalize
   * (which lands 'failed' only if no approved candidate succeeded).
   */
  private async reconcile(scanId: string): Promise<void> {
    const got = await this.repo.getScanWithCandidates(scanId);
    if (!got || got.scan.status !== 'applying') return; // worker finalized normally
    const approved = got.candidates.filter((c) => c.decision === 'approve');
    const touched = approved.some((c) => c.appliedAt != null || c.applyError != null);
    if (touched) {
      await this.repo.finalizeApply(scanId, this.clock.now().toISOString());
    } else {
      await this.repo.revertApplying(scanId);
    }
  }

  // ---------------------------------- reads ---------------------------------

  getScanWithCandidates(scanId: string) {
    return this.repo.getScanWithCandidates(scanId);
  }

  listRecentScans(limit = 20): Promise<ScanSummary[]> {
    return this.repo.listRecentScans(limit);
  }
}

function truncate(value: string | undefined | null, limit: number): string | null {
  if (value == null) return null;
  return value.length <= limit ? value : value.slice(0, limit - 1) + '…';
}

/**
 * Sanitize untrusted LLM-produced reasons before persistence/UI: drop blanks,
 * cap the array length, and truncate each string. Capping count alone is not
 * enough — a single reason could be arbitrarily long.
 */
function cleanReasons(reasons: string[] | undefined | null): string[] | null {
  if (!reasons?.length) return null;
  const cleaned = reasons
    .filter((r) => typeof r === 'string' && r.trim().length > 0)
    .slice(0, SPAM_REASONS_MAX)
    .map((r) => truncate(r, SPAM_REASON_MAX)!);
  return cleaned.length ? cleaned : null;
}

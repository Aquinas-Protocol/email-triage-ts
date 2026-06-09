import { Injectable } from '@nestjs/common';
import { CriteriaService } from '../criteria/criteria.service';
import { GmailPort } from '../gmail/gmail.port';
import { SpamScore, SpamScorer } from '../scoring/spam-scorer.port';
import { encodeThreadId } from '../tokens/thread-token';
import { ProposedCandidate } from './cull.types';
import { EmailCullService, SaveScanResult } from './email-cull.service';

const DEFAULT_QUERY = 'in:inbox newer_than:7d';
const DEFAULT_MAX_RESULTS = 50;
const DEFAULT_THRESHOLD = 85;

/**
 * The scanner — the genericized stand-in for Domo's Curator agent. Searches the
 * fixture inbox, scores each thread with the SpamScorer, and proposes only those
 * at/above the cull-threshold (signing an opaque token per proposed thread). The
 * criteria_hash audit is still recorded by saveScan.
 *
 * Fail-closed: a thread that cannot be scored is skipped, never proposed — a
 * scoring outage can never silently queue a thread for trash.
 *
 * Lifted out of `scripts/scan.ts` so the SAME proposal logic runs in-process
 * behind `POST /api/email-cull/scan` — which is what lets `scan.created` reach
 * the API's EventEmitter2 and stream over the SSE ledger.
 */
@Injectable()
export class ScannerService {
  constructor(
    private readonly gmail: GmailPort,
    private readonly cull: EmailCullService,
    private readonly tokenSecret: string,
    private readonly scorer: SpamScorer,
    private readonly criteria: CriteriaService,
  ) {}

  async scan(opts: { query?: string; maxResults?: number } = {}): Promise<SaveScanResult> {
    const query = opts.query ?? DEFAULT_QUERY;
    const maxResults = opts.maxResults ?? DEFAULT_MAX_RESULTS;
    const threads = await this.gmail.search(query, maxResults);

    const { cullThreshold, cullSignals } = this.criteria.snapshot();
    const threshold = cullThreshold ?? DEFAULT_THRESHOLD;

    const candidates: ProposedCandidate[] = [];
    for (const t of threads) {
      let scored: SpamScore;
      try {
        scored = await this.scorer.score(
          { subject: t.subject, fromAddr: t.fromAddr, snippet: t.snippet },
          { signals: cullSignals },
        );
      } catch {
        continue; // fail-closed: an unscored thread is never proposed for trash
      }
      if (scored.score < threshold) continue; // below threshold => not proposed
      candidates.push({
        threadIdOpaque: encodeThreadId(t.threadId, this.tokenSecret),
        subject: t.subject,
        fromAddr: t.fromAddr,
        snippet: t.snippet,
        lastDate: t.lastDate,
        messageCount: t.messageCount,
        matchReason: `spam score ${scored.score} ≥ threshold ${threshold}`,
        spamScore: scored.score,
        spamReasons: scored.reasons,
      });
    }

    // scannedCount stays the count searched, so the audit shows "scanned N, proposed M".
    return this.cull.saveScan({ candidates, queryUsed: query, scannedCount: threads.length });
  }
}

import { Injectable } from '@nestjs/common';
import { GmailPort } from '../gmail/gmail.port';
import { encodeThreadId } from '../tokens/thread-token';
import { EmailCullService, SaveScanResult } from './email-cull.service';

const DEFAULT_QUERY = 'in:inbox newer_than:7d';
const DEFAULT_MAX_RESULTS = 50;

/**
 * The scanner — the genericized stand-in for Domo's Curator agent. Reads the
 * fixture inbox, signs an opaque token per thread, and proposes them as cull
 * candidates. (Domo uses an LLM to judge each thread against the criteria; this
 * sample proposes every inbox thread — the criteria_hash audit is still recorded.)
 *
 * Lifted out of `scripts/scan.ts` so the SAME proposal logic runs in-process
 * behind `POST /api/email-cull/scan`. Running in the API process is what lets the
 * `scan.created` event reach the API's EventEmitter2 and stream over the SSE
 * ledger — a separate CLI process cannot (its emitter is a different instance).
 */
@Injectable()
export class ScannerService {
  constructor(
    private readonly gmail: GmailPort,
    private readonly cull: EmailCullService,
    private readonly tokenSecret: string,
  ) {}

  async scan(opts: { query?: string; maxResults?: number } = {}): Promise<SaveScanResult> {
    const query = opts.query ?? DEFAULT_QUERY;
    const maxResults = opts.maxResults ?? DEFAULT_MAX_RESULTS;
    const threads = await this.gmail.search(query, maxResults);
    const candidates = threads.map((t) => ({
      threadIdOpaque: encodeThreadId(t.threadId, this.tokenSecret),
      subject: t.subject,
      fromAddr: t.fromAddr,
      snippet: t.snippet,
      lastDate: t.lastDate,
      messageCount: t.messageCount,
      matchReason: 'sender bucket: known-promo',
    }));
    return this.cull.saveScan({ candidates, queryUsed: query, scannedCount: threads.length });
  }
}

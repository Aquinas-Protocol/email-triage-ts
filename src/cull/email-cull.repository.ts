import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { DynamoConfig } from '../dynamo/config';
import {
  CAND_SK_PREFIX,
  candSk,
  GSI1_PK,
  gsi1Sk,
  META_SK,
  scanIdFromPk,
  scanPk,
} from './cull.keys';
import { CullCandidate, CullScan, Decision, ScanSummary } from './cull.types';

type Item = Record<string, any>;

/**
 * The only layer that knows pk/sk/GSI exist. Maps domain objects to/from items
 * and expresses the state-machine writes as DynamoDB conditional updates.
 * Constructed via a factory provider, so it needs no `@Injectable` decorator.
 */
export class EmailCullRepository {
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly cfg: DynamoConfig,
  ) {}

  private get table(): string {
    return this.cfg.tables.emailCull;
  }

  // --------------------------------- writes ---------------------------------

  /**
   * Persist a scan and its candidates. Candidates are written first (unconditional
   * BatchWrite — idempotent because keys are content-addressed and content is
   * deterministic); the META item is PUT last as the commit marker, so a scan is
   * only ever listable/valid once its candidates are durable.
   */
  async putScanWithCandidates(scan: CullScan, candidates: CullCandidate[]): Promise<void> {
    if (candidates.length > 0) {
      await this.batchPut(candidates.map((c) => candidateToItem(c)));
    }
    await this.doc.send(
      new PutCommand({
        TableName: this.table,
        Item: scanToItem(scan),
        ConditionExpression: 'attribute_not_exists(pk) AND attribute_not_exists(sk)',
      }),
    );
  }

  private async batchPut(items: Item[]): Promise<void> {
    for (let i = 0; i < items.length; i += 25) {
      let request: Record<string, { PutRequest: { Item: Item } }[]> = {
        [this.table]: items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } })),
      };
      for (let attempt = 0; attempt < 5; attempt++) {
        const out = await this.doc.send(new BatchWriteCommand({ RequestItems: request }));
        const unprocessed = out.UnprocessedItems ?? {};
        if (!unprocessed[this.table]?.length) break;
        request = unprocessed as typeof request;
        await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
      }
    }
  }

  // --------------------------------- reads ----------------------------------

  async getScan(scanId: string): Promise<CullScan | null> {
    const { Item } = await this.doc.send(
      new GetCommand({ TableName: this.table, Key: { pk: scanPk(scanId), sk: META_SK } }),
    );
    return Item ? itemToScan(Item) : null;
  }

  /** Single-table read: one Query returns the scan META + all its candidates. */
  async getScanWithCandidates(
    scanId: string,
  ): Promise<{ scan: CullScan; candidates: CullCandidate[] } | null> {
    const { Items = [] } = await this.doc.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: 'pk = :pk',
        ExpressionAttributeValues: { ':pk': scanPk(scanId) },
      }),
    );
    const metaItem = Items.find((i) => i.sk === META_SK);
    if (!metaItem) return null;
    const candidates = Items.filter((i) => i.sk !== META_SK)
      .map(itemToCandidate)
      .sort((a, b) => a.ordinal - b.ordinal);
    return { scan: itemToScan(metaItem), candidates };
  }

  async listCandidates(scanId: string): Promise<CullCandidate[]> {
    const { Items = [] } = await this.doc.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: 'pk = :pk AND begins_with(sk, :cand)',
        ExpressionAttributeValues: { ':pk': scanPk(scanId), ':cand': CAND_SK_PREFIX },
      }),
    );
    return Items.map(itemToCandidate).sort((a, b) => a.ordinal - b.ordinal);
  }

  /** Most-recent scans via GSI1 (newest first). Returns the right-sized summary. */
  async listRecentScans(limit: number): Promise<ScanSummary[]> {
    const { Items = [] } = await this.doc.send(
      new QueryCommand({
        TableName: this.table,
        IndexName: 'gsi1',
        KeyConditionExpression: 'gsi1pk = :p',
        ExpressionAttributeValues: { ':p': GSI1_PK },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );
    return Items.map(itemToSummary);
  }

  // -------------------------- state-machine writes --------------------------

  /** Run a conditional write; a failed condition maps to `false` (caller decides 409/no-op). */
  private async conditional(send: () => Promise<unknown>): Promise<boolean> {
    try {
      await send();
      return true;
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return false;
      throw e;
    }
  }

  private metaKey(scanId: string): { pk: string; sk: string } {
    return { pk: scanPk(scanId), sk: META_SK };
  }

  /** Atomic CAS reviewing -> applying — the canonical serialization point. */
  transitionToApplying(scanId: string): Promise<boolean> {
    return this.conditional(() =>
      this.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: this.metaKey(scanId),
          UpdateExpression: 'SET #s = :applying',
          ConditionExpression: '#s = :reviewing',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':applying': 'applying', ':reviewing': 'reviewing' },
        }),
      ),
    );
  }

  /** Roll an applying scan back to reviewing (apply never started). */
  revertApplying(scanId: string): Promise<boolean> {
    return this.conditional(() =>
      this.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: this.metaKey(scanId),
          UpdateExpression: 'SET #s = :reviewing',
          ConditionExpression: '#s = :applying',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':reviewing': 'reviewing', ':applying': 'applying' },
        }),
      ),
    );
  }

  /** First-decision promote pending -> reviewing. CCF means already reviewing (benign). */
  promoteToReviewing(scanId: string): Promise<boolean> {
    return this.conditional(() =>
      this.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: this.metaKey(scanId),
          UpdateExpression: 'SET #s = :reviewing',
          ConditionExpression: '#s = :pending',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':reviewing': 'reviewing', ':pending': 'pending' },
        }),
      ),
    );
  }

  /** Set one candidate's decision. CCF (candidate absent) -> false -> caller counts it ignored. */
  updateCandidateDecision(
    scanId: string,
    candidateId: string,
    decision: Decision,
    decidedAt: string,
  ): Promise<boolean> {
    return this.conditional(() =>
      this.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { pk: scanPk(scanId), sk: candSk(candidateId) },
          UpdateExpression: 'SET #d = :decision, decidedAt = :at',
          ConditionExpression: 'attribute_exists(pk) AND attribute_exists(sk)',
          ExpressionAttributeNames: { '#d': 'decision' },
          ExpressionAttributeValues: { ':decision': decision, ':at': decidedAt },
        }),
      ),
    );
  }

  /** User dismiss / stale expiry: pending|reviewing -> expired. */
  dismissScan(scanId: string, nowIso: string): Promise<boolean> {
    return this.conditional(() =>
      this.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: this.metaKey(scanId),
          UpdateExpression: 'SET #s = :expired, completedAt = :now',
          ConditionExpression: '#s IN (:pending, :reviewing)',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: {
            ':expired': 'expired',
            ':now': nowIso,
            ':pending': 'pending',
            ':reviewing': 'reviewing',
          },
        }),
      ),
    );
  }

  /**
   * Expire pending/reviewing scans started before the cutoff. Queries GSI1 by
   * time, then conditionally expires each (the condition skips any that raced to
   * `applying`). Reuses `dismissScan` — expire and dismiss are the same transition.
   */
  async expireStaleScans(cutoffIso: string, nowIso: string): Promise<number> {
    const { Items = [] } = await this.doc.send(
      new QueryCommand({
        TableName: this.table,
        IndexName: 'gsi1',
        KeyConditionExpression: 'gsi1pk = :p AND gsi1sk < :cut',
        FilterExpression: '#s IN (:pending, :reviewing)',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: {
          ':p': GSI1_PK,
          ':cut': `${cutoffIso}#`,
          ':pending': 'pending',
          ':reviewing': 'reviewing',
        },
      }),
    );
    let expired = 0;
    for (const it of Items) {
      if (await this.dismissScan(scanIdFromPk(it.pk), nowIso)) expired++;
    }
    return expired;
  }

  // ------------------------------- apply writes -----------------------------

  /** Approved candidates not yet applied — drives the apply loop (<=100 items). */
  async listPendingApply(scanId: string): Promise<CullCandidate[]> {
    const all = await this.listCandidates(scanId);
    return all.filter((c) => c.decision === 'approve' && c.appliedAt == null);
  }

  /**
   * Record one trash outcome. Guarded by attribute_not_exists(appliedAt): a
   * succeeded candidate is never clobbered, but a prior *error* stays retryable
   * (appliedAt is the only terminal marker — matching the upstream
   * `applied_at IS NULL` filter). A success also clears any stale error.
   */
  markApplyResult(
    scanId: string,
    candidateId: string,
    outcome: { appliedAt: string | null; applyError: string | null },
  ): Promise<boolean> {
    const Key = { pk: scanPk(scanId), sk: candSk(candidateId) };
    const command = outcome.appliedAt
      ? new UpdateCommand({
          TableName: this.table,
          Key,
          UpdateExpression: 'SET appliedAt = :at REMOVE applyError',
          ConditionExpression: 'attribute_not_exists(appliedAt)',
          ExpressionAttributeValues: { ':at': outcome.appliedAt },
        })
      : new UpdateCommand({
          TableName: this.table,
          Key,
          UpdateExpression: 'SET applyError = :err',
          ConditionExpression: 'attribute_not_exists(appliedAt)',
          ExpressionAttributeValues: { ':err': outcome.applyError ?? 'trash_error' },
        });
    return this.conditional(() => this.doc.send(command));
  }

  /**
   * Tally the apply outcome from the candidate items and move the scan to its
   * terminal state. Guarded by status = applying, so a second finalizer (the
   * reconciler, or a re-trigger) is a no-op against an already-terminal scan.
   * 'failed' only when there were approved candidates and none succeeded.
   */
  async finalizeApply(scanId: string, nowIso: string): Promise<CullScan> {
    const candidates = await this.listCandidates(scanId);
    const approved = candidates.filter((c) => c.decision === 'approve');
    const appliedCount = approved.filter((c) => c.appliedAt != null).length;
    const status = approved.length > 0 && appliedCount === 0 ? 'failed' : 'applied';
    const summary = `applied ${appliedCount}/${approved.length}`;

    await this.conditional(() =>
      this.doc.send(
        new UpdateCommand({
          TableName: this.table,
          Key: this.metaKey(scanId),
          UpdateExpression:
            'SET #s = :status, appliedCount = :ac, completedAt = :now, applySummary = :sum',
          ConditionExpression: '#s = :applying',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: {
            ':status': status,
            ':ac': appliedCount,
            ':now': nowIso,
            ':sum': summary,
            ':applying': 'applying',
          },
        }),
      ),
    );
    return (await this.getScan(scanId))!;
  }
}

// ------------------------------- item mappers -------------------------------

function scanToItem(s: CullScan): Item {
  return {
    pk: scanPk(s.scanId),
    sk: META_SK,
    gsi1pk: GSI1_PK,
    gsi1sk: gsi1Sk(s.startedAt, s.scanId),
    entity: 'scan',
    scanId: s.scanId,
    status: s.status,
    startedAt: s.startedAt,
    completedAt: s.completedAt,
    cronJobId: s.cronJobId,
    candidateCount: s.candidateCount,
    appliedCount: s.appliedCount,
    criteriaVersion: s.criteriaVersion,
    criteriaHash: s.criteriaHash,
    cullThreshold: s.cullThreshold,
    queryUsed: s.queryUsed,
    scannedCount: s.scannedCount,
    warnings: s.warnings,
    applySummary: s.applySummary,
  };
}

function itemToScan(i: Item): CullScan {
  return {
    scanId: i.scanId,
    status: i.status,
    startedAt: i.startedAt,
    completedAt: i.completedAt ?? null,
    cronJobId: i.cronJobId ?? null,
    candidateCount: i.candidateCount ?? 0,
    appliedCount: i.appliedCount ?? 0,
    criteriaVersion: i.criteriaVersion ?? null,
    criteriaHash: i.criteriaHash ?? null,
    cullThreshold: i.cullThreshold ?? null,
    queryUsed: i.queryUsed ?? null,
    scannedCount: i.scannedCount ?? null,
    warnings: i.warnings ?? [],
    applySummary: i.applySummary ?? null,
  };
}

function candidateToItem(c: CullCandidate): Item {
  return {
    pk: scanPk(c.scanId),
    sk: candSk(c.candidateId),
    entity: 'candidate',
    scanId: c.scanId,
    candidateId: c.candidateId,
    ordinal: c.ordinal,
    threadIdOpaque: c.threadIdOpaque,
    subject: c.subject,
    fromAddr: c.fromAddr,
    snippet: c.snippet,
    lastDate: c.lastDate,
    messageCount: c.messageCount,
    matchReason: c.matchReason,
    spamScore: c.spamScore,
    spamReasons: c.spamReasons,
    decision: c.decision,
    // Omitted (not null) when unset so `attribute_not_exists(appliedAt)` — the
    // apply idempotency guard — behaves. removeUndefinedValues drops undefined.
    decidedAt: c.decidedAt ?? undefined,
    appliedAt: c.appliedAt ?? undefined,
    applyError: c.applyError ?? undefined,
  };
}

function itemToCandidate(i: Item): CullCandidate {
  return {
    scanId: i.scanId,
    candidateId: i.candidateId,
    ordinal: i.ordinal ?? 0,
    threadIdOpaque: i.threadIdOpaque,
    subject: i.subject ?? null,
    fromAddr: i.fromAddr ?? null,
    snippet: i.snippet ?? null,
    lastDate: i.lastDate ?? null,
    messageCount: i.messageCount ?? null,
    matchReason: i.matchReason ?? null,
    spamScore: i.spamScore ?? null,
    spamReasons: i.spamReasons ?? null,
    decision: i.decision ?? 'pending',
    decidedAt: i.decidedAt ?? null,
    appliedAt: i.appliedAt ?? null,
    applyError: i.applyError ?? null,
  };
}

function itemToSummary(i: Item): ScanSummary {
  return {
    scanId: scanIdFromPk(i.pk),
    status: i.status,
    startedAt: i.startedAt,
    candidateCount: i.candidateCount ?? 0,
  };
}

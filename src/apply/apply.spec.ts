import { join } from 'node:path';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { SystemClock } from '../common/clock';
import { CriteriaService } from '../criteria/criteria.service';
import { ScanConflictError } from '../cull/cull.errors';
import { EmailCullRepository } from '../cull/email-cull.repository';
import { EmailCullService } from '../cull/email-cull.service';
import { loadDynamoConfig } from '../dynamo/config';
import { makeDocClient, makeDynamoClient } from '../dynamo/client';
import { recreateTables } from '../dynamo/tables';
import { FixtureGmailAdapter } from '../gmail/fixture-gmail.adapter';
import { GmailPort, GmailThread, TrashResult } from '../gmail/gmail.port';
import { encodeThreadId } from '../tokens/thread-token';
import { InProcessApplyRunner } from './apply-runner';

const SECRET = 'apply-secret';
const CRITERIA_FIXTURE = join(__dirname, '../../fixtures/criteria.example.md');
const cfg = loadDynamoConfig();

/** A scriptable Gmail double that throws on the Nth trash call (simulated crash). */
class ScriptedGmail extends GmailPort {
  calls = 0;
  constructor(private readonly throwAt: number) {
    super();
  }
  search(): Promise<GmailThread[]> {
    return Promise.resolve([]);
  }
  async trashThread(): Promise<TrashResult> {
    this.calls += 1;
    if (this.calls === this.throwAt) throw new Error('simulated worker crash');
    return { ok: true };
  }
}

describe('apply + reconciliation (integration, DynamoDB Local)', () => {
  let client: DynamoDBClient;
  let repo: EmailCullRepository;
  let criteria: CriteriaService;
  let clock: SystemClock;
  let fixtureGmail: FixtureGmailAdapter;

  beforeAll(() => {
    client = makeDynamoClient(cfg);
    const doc = makeDocClient(client);
    repo = new EmailCullRepository(doc, cfg);
    criteria = new CriteriaService(CRITERIA_FIXTURE);
    clock = new SystemClock();
    fixtureGmail = new FixtureGmailAdapter(doc, cfg, SECRET);
  });

  beforeEach(() => recreateTables(client, cfg));
  afterAll(() => client.destroy());

  const makeService = (gmail: GmailPort): EmailCullService =>
    new EmailCullService(repo, criteria, clock, SECRET, new InProcessApplyRunner({ repo, gmail, clock }));

  const thread = (i: number, labelIds = ['INBOX']): GmailThread => ({
    threadId: `THREAD_${i}`,
    labelIds,
    messageCount: 1,
    subject: `S${i}`,
    fromAddr: `promo${i}@example-sender.test`,
    snippet: '',
    lastDate: '2026-03-01T00:00:00.000Z',
  });

  async function reviewingScan(
    n: number,
    seedFixtures = false,
  ): Promise<{ scanId: string; service: EmailCullService }> {
    const service = makeService(fixtureGmail);
    if (seedFixtures) {
      for (let i = 0; i < n; i++) await fixtureGmail.putThread(thread(i));
    }
    const { scanId } = await service.saveScan({
      candidates: Array.from({ length: n }, (_, i) => ({
        threadIdOpaque: encodeThreadId(`THREAD_${i}`, SECRET),
        messageCount: 1,
        fromAddr: `promo${i}@example-sender.test`,
      })),
    });
    const { candidates } = (await service.getScanWithCandidates(scanId))!;
    await service.setDecisions(
      scanId,
      candidates.map((c) => ({ candidateId: c.candidateId, decision: 'approve' as const })),
    );
    return { scanId, service };
  }

  it('applies approved candidates and trashes the threads', async () => {
    const { scanId, service } = await reviewingScan(2, true);
    const scan = await service.apply(scanId);
    expect(scan.status).toBe('applied');
    expect(scan.appliedCount).toBe(2);
    expect(await fixtureGmail.search('', 10)).toHaveLength(0); // inbox emptied
  });

  it('skips a thread that changed since the scan (stale-thread guard)', async () => {
    const { scanId, service } = await reviewingScan(2, true);
    await fixtureGmail.putThread(thread(1, ['INBOX', 'STARRED'])); // STARRED added after scan
    const scan = await service.apply(scanId);
    expect(scan.status).toBe('applied'); // the other one succeeded
    expect(scan.appliedCount).toBe(1);

    const { candidates } = (await service.getScanWithCandidates(scanId))!;
    const starred = candidates.find((c) => c.threadIdOpaque === encodeThreadId('THREAD_1', SECRET))!;
    expect(starred.applyError).toContain('thread_changed');
    expect(starred.appliedAt).toBeNull();
  });

  it('409s when applying a scan that is not reviewing', async () => {
    const { scanId, service } = await reviewingScan(1, true);
    await service.apply(scanId); // -> applied
    await expect(service.apply(scanId)).rejects.toThrow(ScanConflictError);
  });

  it('markApplyResult keeps a prior error retryable but a success terminal', async () => {
    const { scanId, service } = await reviewingScan(1, true);
    const cid = (await service.getScanWithCandidates(scanId))!.candidates[0].candidateId;

    expect(await repo.markApplyResult(scanId, cid, { appliedAt: null, applyError: 'thread_changed' })).toBe(true);
    // retry to success clears the prior error
    const at = '2026-03-01T00:00:00.000Z';
    expect(await repo.markApplyResult(scanId, cid, { appliedAt: at, applyError: null })).toBe(true);
    const done = (await repo.listCandidates(scanId)).find((c) => c.candidateId === cid)!;
    expect(done.appliedAt).not.toBeNull();
    expect(done.applyError).toBeNull();
    // a success is terminal: a late error write is rejected
    expect(await repo.markApplyResult(scanId, cid, { appliedAt: null, applyError: 'late' })).toBe(false);
  });

  it('reconciles a crash-before-progress back to reviewing', async () => {
    const { scanId } = await reviewingScan(2);
    const service = makeService(new ScriptedGmail(1)); // throws on the first trash
    await expect(service.apply(scanId)).rejects.toThrow();
    expect((await repo.getScan(scanId))!.status).toBe('reviewing');
  });

  it('reconciles a crash-after-partial-progress to a terminal state (no dangling applying)', async () => {
    const { scanId } = await reviewingScan(2);
    const service = makeService(new ScriptedGmail(2)); // first ok, second throws
    await expect(service.apply(scanId)).rejects.toThrow();
    const scan = (await repo.getScan(scanId))!;
    expect(scan.status).not.toBe('applying');
    expect(scan.status).toBe('applied'); // one candidate succeeded before the crash
  });
});

import { join } from 'node:path';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { FixedClock } from '../common/clock';
import { CriteriaService } from '../criteria/criteria.service';
import { loadDynamoConfig } from '../dynamo/config';
import { makeDocClient, makeDynamoClient } from '../dynamo/client';
import { recreateTables } from '../dynamo/tables';
import { encodeThreadId } from '../tokens/thread-token';
import { ScanConflictError, ScanNotFoundError } from './cull.errors';
import { ProposedCandidate } from './cull.types';
import { EmailCullRepository } from './email-cull.repository';
import { EmailCullService } from './email-cull.service';

const SECRET = 'state-secret';
const CRITERIA_FIXTURE = join(__dirname, '../../fixtures/criteria.example.md');
const BASE = new Date('2026-03-01T00:00:00.000Z');
const hours = (h: number): number => h * 3_600_000;
const cfg = loadDynamoConfig();

const cand = (i: number): ProposedCandidate => ({
  threadIdOpaque: encodeThreadId(`THREAD_${i}`, SECRET),
  fromAddr: `promo${i}@example-sender.test`,
  matchReason: 'sender bucket: known-promo',
});

describe('EmailCull state machine (integration, DynamoDB Local)', () => {
  let client: DynamoDBClient;
  let repo: EmailCullRepository;
  let service: EmailCullService;
  let clock: FixedClock;

  beforeAll(() => {
    client = makeDynamoClient(cfg);
    repo = new EmailCullRepository(makeDocClient(client), cfg);
    clock = new FixedClock(BASE);
    service = new EmailCullService(repo, new CriteriaService(CRITERIA_FIXTURE), clock, SECRET);
  });

  beforeEach(async () => {
    clock.set(BASE);
    await recreateTables(client, cfg);
  });

  afterAll(() => client.destroy());

  async function pendingScan(n = 2): Promise<{ scanId: string; candidateIds: string[] }> {
    const { scanId } = await service.saveScan({
      candidates: Array.from({ length: n }, (_, i) => cand(i)),
    });
    const { candidates } = (await service.getScanWithCandidates(scanId))!;
    return { scanId, candidateIds: candidates.map((c) => c.candidateId) };
  }

  it('promotes pending -> reviewing and records a decision', async () => {
    const { scanId, candidateIds } = await pendingScan(2);
    const res = await service.setDecisions(scanId, [
      { candidateId: candidateIds[0], decision: 'approve' },
    ]);
    expect(res).toEqual({ updated: 1, ignored: 0 });

    const { scan, candidates } = (await service.getScanWithCandidates(scanId))!;
    expect(scan.status).toBe('reviewing');
    const decided = candidates.find((c) => c.candidateId === candidateIds[0])!;
    expect(decided.decision).toBe('approve');
    expect(decided.decidedAt).not.toBeNull();
  });

  it('ignores unknown candidate ids but applies known ones', async () => {
    const { scanId, candidateIds } = await pendingScan(1);
    const res = await service.setDecisions(scanId, [
      { candidateId: candidateIds[0], decision: 'approve' },
      { candidateId: 'does-not-exist', decision: 'reject' },
    ]);
    expect(res).toEqual({ updated: 1, ignored: 1 });
  });

  it('refuses decisions once the scan is applying', async () => {
    const { scanId, candidateIds } = await pendingScan(1);
    await service.setDecisions(scanId, [{ candidateId: candidateIds[0], decision: 'approve' }]);
    expect(await service.transitionToApplying(scanId)).toBe(true);
    await expect(
      service.setDecisions(scanId, [{ candidateId: candidateIds[0], decision: 'reject' }]),
    ).rejects.toThrow(ScanConflictError);
  });

  it('throws ScanNotFoundError for a missing scan', async () => {
    await expect(service.setDecisions('nope', [])).rejects.toThrow(ScanNotFoundError);
  });

  it('transitionToApplying succeeds only from reviewing', async () => {
    const { scanId, candidateIds } = await pendingScan(1);
    expect(await service.transitionToApplying(scanId)).toBe(false); // still pending
    await service.setDecisions(scanId, [{ candidateId: candidateIds[0], decision: 'approve' }]);
    expect(await service.transitionToApplying(scanId)).toBe(true); // reviewing -> applying
    expect(await service.transitionToApplying(scanId)).toBe(false); // already applying
  });

  it('revertApplying rolls applying back to reviewing', async () => {
    const { scanId, candidateIds } = await pendingScan(1);
    await service.setDecisions(scanId, [{ candidateId: candidateIds[0], decision: 'approve' }]);
    await service.transitionToApplying(scanId);
    expect(await repo.revertApplying(scanId)).toBe(true);
    expect((await service.getScanWithCandidates(scanId))!.scan.status).toBe('reviewing');
  });

  it('dismiss expires a pending scan but not a terminal one', async () => {
    const a = await pendingScan(1);
    expect(await service.dismiss(a.scanId)).toBe(true);
    expect((await service.getScanWithCandidates(a.scanId))!.scan.status).toBe('expired');

    const applied = await service.saveScan({ candidates: [] }); // zero candidates -> applied
    expect(await service.dismiss(applied.scanId)).toBe(false);
  });

  it('expires a scan older than the 24h window', async () => {
    const stale = await pendingScan(1);
    clock.set(new Date(BASE.getTime() + hours(25)));
    expect(await service.expireStale()).toBe(1);
    expect((await service.getScanWithCandidates(stale.scanId))!.scan.status).toBe('expired');
  });

  it('keeps a scan just under the 24h window', async () => {
    const fresh = await pendingScan(1);
    clock.set(new Date(BASE.getTime() + hours(23)));
    expect(await service.expireStale()).toBe(0);
    expect((await service.getScanWithCandidates(fresh.scanId))!.scan.status).toBe('pending');
  });
});

import { join } from 'node:path';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { SystemClock } from '../common/clock';
import { CriteriaService } from '../criteria/criteria.service';
import { loadDynamoConfig } from '../dynamo/config';
import { makeDocClient, makeDynamoClient } from '../dynamo/client';
import { recreateTables } from '../dynamo/tables';
import { encodeThreadId } from '../tokens/thread-token';
import { EmailCullRepository } from './email-cull.repository';
import { EmailCullService } from './email-cull.service';
import { ProposedCandidate } from './cull.types';

const SECRET = 'integration-secret';
const cfg = loadDynamoConfig();

function cand(i: number, overrides: Partial<ProposedCandidate> = {}): ProposedCandidate {
  return {
    threadIdOpaque: encodeThreadId(`THREAD_${i}`, SECRET),
    subject: `Subject ${i}`,
    fromAddr: `promo${i}@example-sender.test`,
    matchReason: 'sender bucket: known-promo',
    ...overrides,
  };
}

describe('EmailCullService.saveScan (integration, DynamoDB Local)', () => {
  let client: DynamoDBClient;
  let service: EmailCullService;

  beforeAll(() => {
    client = makeDynamoClient(cfg);
    const repo = new EmailCullRepository(makeDocClient(client), cfg);
    service = new EmailCullService(repo, new CriteriaService(CRITERIA_FIXTURE), new SystemClock(), SECRET);
  });

  beforeEach(() => recreateTables(client, cfg));
  afterAll(() => client.destroy());

  it('stores candidates, marks the scan pending, and snapshots the criteria audit', async () => {
    const res = await service.saveScan({ candidates: [cand(0), cand(1), cand(2)], scannedCount: 9 });
    expect(res).toMatchObject({ stored: 3, droppedCap: 0, droppedDuplicate: 0, rejectedToken: 0 });

    const got = await service.getScanWithCandidates(res.scanId);
    expect(got).not.toBeNull();
    expect(got!.scan.status).toBe('pending');
    expect(got!.scan.candidateCount).toBe(3);
    expect(got!.scan.criteriaVersion).toBe(3);
    expect(got!.scan.criteriaHash).toMatch(/^[0-9a-f]{12}$/);
  });

  it('returns candidates in proposal order despite the content-hash sort key', async () => {
    const { scanId } = await service.saveScan({ candidates: [cand(0), cand(1), cand(2)] });
    const { candidates } = (await service.getScanWithCandidates(scanId))!;
    expect(candidates.map((c) => c.ordinal)).toEqual([0, 1, 2]);
    expect(candidates.map((c) => c.threadIdOpaque)).toEqual([
      encodeThreadId('THREAD_0', SECRET),
      encodeThreadId('THREAD_1', SECRET),
      encodeThreadId('THREAD_2', SECRET),
    ]);
  });

  it('rejects unsigned tokens and never stores them', async () => {
    const unsigned = encodeThreadId('THREAD_X'); // no secret => unsigned
    const res = await service.saveScan({ candidates: [cand(0), { threadIdOpaque: unsigned }] });
    expect(res.rejectedToken).toBe(1);
    expect(res.stored).toBe(1);
    const { scan } = (await service.getScanWithCandidates(res.scanId))!;
    expect(scan.warnings).toContain('rejected_unsigned(1)');
  });

  it('dedups duplicate tokens within a scan', async () => {
    const res = await service.saveScan({ candidates: [cand(0), cand(0), cand(1)] });
    expect(res).toMatchObject({ stored: 2, droppedDuplicate: 1 });
    const { scan } = (await service.getScanWithCandidates(res.scanId))!;
    expect(scan.warnings).toContain('dedup(1)');
  });

  it('caps at 100 candidates and records cap_exceeded in warnings', async () => {
    const many = Array.from({ length: 101 }, (_, i) => cand(i));
    const res = await service.saveScan({ candidates: many });
    expect(res).toMatchObject({ stored: 100, droppedCap: 1 });
    const { scan, candidates } = (await service.getScanWithCandidates(res.scanId))!;
    expect(candidates).toHaveLength(100);
    expect(scan.warnings).toContain('cap_exceeded(1)');
  });

  it('finalizes a zero-candidate scan as applied (nothing to trash)', async () => {
    const res = await service.saveScan({ candidates: [] });
    expect(res.stored).toBe(0);
    const { scan, candidates } = (await service.getScanWithCandidates(res.scanId))!;
    expect(scan.status).toBe('applied');
    expect(scan.candidateCount).toBe(0);
    expect(scan.completedAt).not.toBeNull();
    expect(candidates).toHaveLength(0);
  });

  it('lists a scan via GSI1 only after the META commit marker is written', async () => {
    const { scanId } = await service.saveScan({ candidates: [cand(0)] });
    const recent = await service.listRecentScans(20);
    expect(recent.map((s) => s.scanId)).toContain(scanId);
    expect(recent.find((s) => s.scanId === scanId)).toMatchObject({ status: 'pending', candidateCount: 1 });
  });
});

const CRITERIA_FIXTURE = join(__dirname, '../../fixtures/criteria.example.md');

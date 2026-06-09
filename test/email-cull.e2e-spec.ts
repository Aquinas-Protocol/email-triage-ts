import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import request from 'supertest';
import { ProposedCandidate } from '../src/cull/cull.types';
import { EmailCullService } from '../src/cull/email-cull.service';
import { loadDynamoConfig } from '../src/dynamo/config';
import { makeDynamoClient } from '../src/dynamo/client';
import { recreateTables } from '../src/dynamo/tables';
import { encodeThreadId } from '../src/tokens/thread-token';
import { AppModule } from '../src/app.module';

const SECRET = 'e2e-secret';
process.env.THREAD_TOKEN_SECRET = SECRET;

const cfg = loadDynamoConfig();
const cand = (i: number): ProposedCandidate => ({
  threadIdOpaque: encodeThreadId(`THREAD_${i}`, SECRET),
  subject: `Subject ${i}`,
  fromAddr: `promo${i}@example-sender.test`,
  matchReason: 'sender bucket: known-promo',
});

describe('Email-cull REST API (e2e)', () => {
  let app: INestApplication;
  let service: EmailCullService;
  let client: DynamoDBClient;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    service = app.get(EmailCullService);
    client = makeDynamoClient(cfg);
  });

  beforeEach(() => recreateTables(client, cfg));

  afterAll(async () => {
    await app.close();
    client.destroy();
  });

  async function seedPendingScan(): Promise<{ scanId: string; candidateIds: string[] }> {
    const { scanId } = await service.saveScan({ candidates: [cand(0), cand(1)] });
    const { candidates } = (await service.getScanWithCandidates(scanId))!;
    return { scanId, candidateIds: candidates.map((c) => c.candidateId) };
  }

  const server = () => app.getHttpServer();

  it('GET /scans lists recent scans', async () => {
    const { scanId } = await seedPendingScan();
    const res = await request(server()).get('/api/email-cull/scans').expect(200);
    expect(res.body.scans.map((s: { scanId: string }) => s.scanId)).toContain(scanId);
  });

  it('GET /scans/:id returns the scan and its candidates', async () => {
    const { scanId } = await seedPendingScan();
    const res = await request(server()).get(`/api/email-cull/scans/${scanId}`).expect(200);
    expect(res.body.scan.status).toBe('pending');
    expect(res.body.candidates).toHaveLength(2);
  });

  it('persists spam score and sanitizes reasons (drops blanks, caps count + length)', async () => {
    const { scanId } = await service.saveScan({
      candidates: [
        {
          threadIdOpaque: encodeThreadId('THREAD_SCORED', SECRET),
          subject: 'Scored',
          fromAddr: 'promo@example-sender.test',
          spamScore: 92,
          spamReasons: ['x'.repeat(300), '', '   ', 'r2', 'r3', 'r4', 'r5', 'r6'],
        },
      ],
    });
    const { candidates } = (await service.getScanWithCandidates(scanId))!;
    expect(candidates).toHaveLength(1);
    const c = candidates[0];
    expect(c.spamScore).toBe(92);
    expect(c.spamReasons).not.toBeNull();
    expect(c.spamReasons!.length).toBeLessThanOrEqual(5); // array capped
    expect(c.spamReasons!.every((r) => r.trim().length > 0)).toBe(true); // blanks dropped
    expect(c.spamReasons![0].length).toBeLessThanOrEqual(200); // each truncated
  });

  it('GET /scans/:id 404s for an unknown scan', async () => {
    await request(server()).get('/api/email-cull/scans/missing').expect(404);
  });

  it('POST /decisions promotes pending -> reviewing', async () => {
    const { scanId, candidateIds } = await seedPendingScan();
    const res = await request(server())
      .post(`/api/email-cull/scans/${scanId}/decisions`)
      .send({ decisions: [{ candidateId: candidateIds[0], decision: 'approve' }] })
      .expect(200);
    expect(res.body).toEqual({ updated: 1, ignored: 0 });

    const after = await request(server()).get(`/api/email-cull/scans/${scanId}`);
    expect(after.body.scan.status).toBe('reviewing');
  });

  it('POST /decisions 400s on an invalid decision value', async () => {
    const { scanId } = await seedPendingScan();
    await request(server())
      .post(`/api/email-cull/scans/${scanId}/decisions`)
      .send({ decisions: [{ candidateId: 'x', decision: 'nope' }] })
      .expect(400);
  });

  it('POST /dismiss expires the scan; further decisions 409', async () => {
    const { scanId, candidateIds } = await seedPendingScan();
    await request(server())
      .post(`/api/email-cull/scans/${scanId}/dismiss`)
      .expect(200, { dismissed: true });
    await request(server())
      .post(`/api/email-cull/scans/${scanId}/decisions`)
      .send({ decisions: [{ candidateId: candidateIds[0], decision: 'approve' }] })
      .expect(409);
  });

  it('GET /criteria returns the criteria document', async () => {
    const res = await request(server()).get('/api/email-cull/criteria').expect(200);
    expect(res.body.path).toBe('criteria.example.md');
    expect(res.body.content).toContain('Email Cull Criteria');
  });
});

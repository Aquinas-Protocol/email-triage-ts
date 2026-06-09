import * as http from 'node:http';
import { AddressInfo } from 'node:net';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import request from 'supertest';
import { LedgerEvent } from '../src/cull/ledger.events';
import { loadDynamoConfig } from '../src/dynamo/config';
import { makeDynamoClient } from '../src/dynamo/client';
import { recreateTables } from '../src/dynamo/tables';
import { FixtureGmailAdapter } from '../src/gmail/fixture-gmail.adapter';
import { GmailPort, GmailThread } from '../src/gmail/gmail.port';
import { ScoreableEmail, SpamScore, SpamScorer } from '../src/scoring/spam-scorer.port';
import { AppModule } from '../src/app.module';

const SECRET = 'scan-e2e-secret';
process.env.THREAD_TOKEN_SECRET = SECRET;

const cfg = loadDynamoConfig();

const thread = (i: number): GmailThread => ({
  threadId: `THREAD_${i}`,
  labelIds: ['INBOX'],
  messageCount: 1,
  subject: `Subject ${i}`,
  fromAddr: `promo${i}@example-sender.test`,
  snippet: 'limited time offer',
  lastDate: '2026-03-01T00:00:00.000Z',
});

// Deterministic scorer override: keeps candidate counts exact and decoupled from
// the fixture hash. `scoreFn` is reset before each test and tuned per case.
const scorerStub = {
  scoreFn: (_email: ScoreableEmail): number => 99,
  score(email: ScoreableEmail): Promise<SpamScore> {
    return Promise.resolve({
      score: this.scoreFn(email),
      reasons: ['stub'],
      promptId: 'stub',
      promptVersion: 'v0',
    });
  },
};

/**
 * Minimal HTTP-level SSE consumer. The ledger gateway is a cold
 * `fromEvent(emitter, ...)` Observable, so the server-side listener is only
 * registered once the SSE request is handled — and `scan.created` is emitted
 * SYNCHRONOUSLY inside the POST handler. So the stream MUST be opened (and
 * `connected` awaited) BEFORE the POST, or the frame is missed (no replay).
 * `next()` also scans already-buffered events, closing the last timing gap.
 */
function openLedgerStream(port: number): {
  connected: Promise<void>;
  next: (predicate: (e: LedgerEvent) => boolean, timeoutMs?: number) => Promise<LedgerEvent>;
  close: () => void;
} {
  const events: LedgerEvent[] = [];
  const waiters: Array<{ predicate: (e: LedgerEvent) => boolean; resolve: (e: LedgerEvent) => void }> = [];
  let resolveConnected: () => void;
  const connected = new Promise<void>((r) => (resolveConnected = r));
  let buffer = '';

  const req = http.get(
    { host: '127.0.0.1', port, path: '/api/email-cull/ledger', headers: { Accept: 'text/event-stream' } },
    (res) => {
      res.setEncoding('utf8');
      resolveConnected(); // headers received => the emitter listener is registered server-side
      res.on('data', (chunk: string) => {
        buffer += chunk;
        let sep: number;
        while ((sep = buffer.indexOf('\n\n')) !== -1) {
          const frame = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          const dataLine = frame.split('\n').find((l) => l.startsWith('data:'));
          if (!dataLine) continue;
          const evt = JSON.parse(dataLine.slice('data:'.length).trim()) as LedgerEvent;
          events.push(evt);
          for (let i = waiters.length - 1; i >= 0; i--) {
            if (waiters[i].predicate(evt)) waiters.splice(i, 1)[0].resolve(evt);
          }
        }
      });
    },
  );
  req.on('error', () => {}); // destroyed on teardown

  return {
    connected,
    next(predicate, timeoutMs = 5000) {
      const buffered = events.find(predicate);
      if (buffered) return Promise.resolve(buffered);
      return new Promise<LedgerEvent>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('SSE event not received in time')), timeoutMs);
        waiters.push({ predicate, resolve: (e) => (clearTimeout(timer), resolve(e)) });
      });
    },
    close: () => req.destroy(),
  };
}

describe('Scan trigger endpoint (e2e)', () => {
  let app: INestApplication;
  let client: DynamoDBClient;
  let fixtureGmail: FixtureGmailAdapter;
  let port: number;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SpamScorer)
      .useValue(scorerStub)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0); // a real socket is needed for the HTTP SSE consumer
    port = (app.getHttpServer().address() as AddressInfo).port;
    fixtureGmail = app.get(GmailPort) as FixtureGmailAdapter;
    client = makeDynamoClient(cfg);
  });

  beforeEach(() => {
    scorerStub.scoreFn = () => 99; // all-pass by default
    return recreateTables(client, cfg);
  });

  afterAll(async () => {
    await app.close();
    client.destroy();
  });

  const server = () => app.getHttpServer();
  const seedInbox = async (n: number) => {
    for (let i = 0; i < n; i++) await fixtureGmail.putThread(thread(i));
  };

  it('POST /scan proposes the fixture inbox and streams scan.created over SSE', async () => {
    await seedInbox(3);

    const stream = openLedgerStream(port);
    await stream.connected; // subscribe before we fire the (synchronous) emit
    const scanCreated = stream.next((e) => e.event === 'scan.created');

    const res = await request(server()).post('/api/email-cull/scan').expect(201);
    expect(res.body.scanId).toBeDefined();
    expect(res.body.stored).toBe(3);

    const evt = await scanCreated;
    expect(evt).toMatchObject({ event: 'scan.created', scanId: res.body.scanId, candidateCount: 3 });
    stream.close();

    const list = await request(server()).get('/api/email-cull/scans').expect(200);
    expect(list.body.scans.map((s: { scanId: string }) => s.scanId)).toContain(res.body.scanId);
  });

  it('POST /scan filters threads scoring below the criteria threshold', async () => {
    await seedInbox(3);
    scorerStub.scoreFn = (e) => (e.subject === 'Subject 1' ? 10 : 99); // one below the default 85

    const stream = openLedgerStream(port);
    await stream.connected;
    const scanCreated = stream.next((e) => e.event === 'scan.created');

    const res = await request(server()).post('/api/email-cull/scan').expect(201);
    expect(res.body.stored).toBe(2); // 1 of 3 filtered out

    const evt = await scanCreated;
    expect(evt).toMatchObject({ event: 'scan.created', scanId: res.body.scanId, candidateCount: 2 });
    stream.close();

    const detail = await request(server()).get(`/api/email-cull/scans/${res.body.scanId}`).expect(200);
    expect(detail.body.scan.scannedCount).toBe(3); // scanned 3, proposed 2
    expect(detail.body.scan.cullThreshold).toBe(85); // per-scan threshold audit
    expect(detail.body.candidates).toHaveLength(2);
    expect(detail.body.candidates[0].spamScore).toBe(99);
    expect(detail.body.candidates[0].spamReasons).toEqual(['stub']);
  });

  it('POST /scan on an empty inbox stores zero candidates (zero-candidate branch)', async () => {
    const res = await request(server()).post('/api/email-cull/scan').expect(201);
    expect(res.body.stored).toBe(0);

    const detail = await request(server()).get(`/api/email-cull/scans/${res.body.scanId}`).expect(200);
    expect(detail.body.scan.status).toBe('applied');
    expect(detail.body.candidates).toHaveLength(0);
  });
});

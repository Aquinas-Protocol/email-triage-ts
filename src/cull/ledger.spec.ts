import { join } from 'node:path';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InProcessApplyRunner } from '../apply/apply-runner';
import { SystemClock } from '../common/clock';
import { CriteriaService } from '../criteria/criteria.service';
import { loadDynamoConfig } from '../dynamo/config';
import { makeDocClient, makeDynamoClient } from '../dynamo/client';
import { recreateTables } from '../dynamo/tables';
import { FixtureGmailAdapter } from '../gmail/fixture-gmail.adapter';
import { GmailThread } from '../gmail/gmail.port';
import { encodeThreadId } from '../tokens/thread-token';
import { EmailCullRepository } from './email-cull.repository';
import { EmailCullService } from './email-cull.service';
import { LEDGER_EVENT, LedgerEvent } from './ledger.events';

const SECRET = 'ledger-secret';
const cfg = loadDynamoConfig();
const CRITERIA = join(__dirname, '../../fixtures/criteria.example.md');

const thread = (i: number): GmailThread => ({
  threadId: `THREAD_${i}`,
  labelIds: ['INBOX'],
  messageCount: 1,
  subject: `S${i}`,
  fromAddr: `promo${i}@example-sender.test`,
  snippet: '',
  lastDate: '2026-03-01T00:00:00.000Z',
});

describe('SSE ledger emission (integration, DynamoDB Local)', () => {
  let client: DynamoDBClient;
  let service: EmailCullService;
  let fixtureGmail: FixtureGmailAdapter;
  const events: LedgerEvent[] = [];

  beforeAll(() => {
    client = makeDynamoClient(cfg);
    const doc = makeDocClient(client);
    const repo = new EmailCullRepository(doc, cfg);
    const clock = new SystemClock();
    fixtureGmail = new FixtureGmailAdapter(doc, cfg, SECRET);

    const emitter = new EventEmitter2();
    emitter.on(LEDGER_EVENT, (e: LedgerEvent) => events.push(e));
    const sink = (e: LedgerEvent): boolean => emitter.emit(LEDGER_EVENT, e);
    const runner = new InProcessApplyRunner({ repo, gmail: fixtureGmail, clock }, sink);
    service = new EmailCullService(repo, new CriteriaService(CRITERIA), clock, SECRET, runner, emitter);
  });

  beforeEach(async () => {
    events.length = 0;
    await recreateTables(client, cfg);
  });

  afterAll(() => client.destroy());

  it('streams scan.created, decision.recorded and apply.* across the lifecycle', async () => {
    await fixtureGmail.putThread(thread(0));
    const { scanId } = await service.saveScan({
      candidates: [{ threadIdOpaque: encodeThreadId('THREAD_0', SECRET), messageCount: 1 }],
    });
    const cid = (await service.getScanWithCandidates(scanId))!.candidates[0].candidateId;
    await service.setDecisions(scanId, [{ candidateId: cid, decision: 'approve' }]);
    await service.apply(scanId);

    const kinds = events.map((e) => e.event);
    expect(kinds).toContain('scan.created');
    expect(kinds).toContain('decision.recorded');
    expect(kinds).toContain('apply.started');
    expect(kinds).toContain('apply.candidate');
    expect(kinds).toContain('apply.finished');
  });
});

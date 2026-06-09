import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LocalSubprocessApplyRunner } from '../src/apply/apply-runner';
import { SystemClock } from '../src/common/clock';
import { CriteriaService } from '../src/criteria/criteria.service';
import { EmailCullRepository } from '../src/cull/email-cull.repository';
import { EmailCullService } from '../src/cull/email-cull.service';
import { loadDynamoConfig } from '../src/dynamo/config';
import { makeDocClient, makeDynamoClient } from '../src/dynamo/client';
import { createTables } from '../src/dynamo/tables';
import { FixtureGmailAdapter } from '../src/gmail/fixture-gmail.adapter';
import { GmailThread } from '../src/gmail/gmail.port';
import { FixtureSpamScorer } from '../src/scoring/fixture-spam-scorer';
import { encodeThreadId } from '../src/tokens/thread-token';

/**
 * One-command pipeline demo: seed -> scan -> approve -> apply, driving the REAL
 * out-of-process apply worker (LocalSubprocessApplyRunner spawns it). Requires
 * DynamoDB Local running (`npm run db:start`).
 */
async function main(): Promise<void> {
  const cfg = loadDynamoConfig();
  const client = makeDynamoClient(cfg);
  const doc = makeDocClient(client);
  const secret = process.env.THREAD_TOKEN_SECRET ?? 'dev-thread-token-secret';

  await createTables(client, cfg);

  const gmail = new FixtureGmailAdapter(doc, cfg, secret);
  const repo = new EmailCullRepository(doc, cfg);
  const criteria = new CriteriaService(join(process.cwd(), 'fixtures', 'criteria.example.md'));
  const runner = new LocalSubprocessApplyRunner((e) => console.log('  ledger:', JSON.stringify(e)));
  const service = new EmailCullService(repo, criteria, new SystemClock(), secret, runner);

  const threads: GmailThread[] = JSON.parse(
    readFileSync(join(process.cwd(), 'fixtures', 'threads.example.json'), 'utf8'),
  );
  for (const t of threads) await gmail.putThread(t);
  console.log(`1. seeded ${threads.length} fixture inbox threads`);

  const inbox = await gmail.search('in:inbox newer_than:7d', 50);
  const scorer = new FixtureSpamScorer();
  const { cullThreshold, cullSignals } = criteria.snapshot();
  const threshold = cullThreshold ?? 85;
  const scored = await Promise.all(
    inbox.map(async (t) => ({
      t,
      s: await scorer.score(
        { subject: t.subject, fromAddr: t.fromAddr, snippet: t.snippet },
        { signals: cullSignals },
      ),
    })),
  );
  const proposed = scored.filter(({ s }) => s.score >= threshold);
  const { scanId } = await service.saveScan({
    candidates: proposed.map(({ t, s }) => ({
      threadIdOpaque: encodeThreadId(t.threadId, secret),
      subject: t.subject,
      fromAddr: t.fromAddr,
      snippet: t.snippet,
      messageCount: t.messageCount,
      matchReason: `spam score ${s.score} ≥ threshold ${threshold}`,
      spamScore: s.score,
      spamReasons: s.reasons,
    })),
  });
  console.log(
    `2. scan ${scanId}: scored ${inbox.length}, proposed ${proposed.length} (threshold ${threshold})`,
  );

  const { candidates } = (await service.getScanWithCandidates(scanId))!;
  await service.setDecisions(
    scanId,
    candidates.map((c) => ({ candidateId: c.candidateId, decision: 'approve' as const })),
  );
  console.log(`3. approved ${candidates.length} candidates (scan -> reviewing)`);

  console.log('4. applying via out-of-process worker:');
  const final = await service.apply(scanId);
  console.log(`5. done: status=${final.status} applied=${final.appliedCount}/${candidates.length}`);

  client.destroy();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

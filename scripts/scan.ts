import { join } from 'node:path';
import { SystemClock } from '../src/common/clock';
import { CriteriaService } from '../src/criteria/criteria.service';
import { loadDynamoConfig } from '../src/dynamo/config';
import { makeDocClient, makeDynamoClient } from '../src/dynamo/client';
import { EmailCullRepository } from '../src/cull/email-cull.repository';
import { EmailCullService } from '../src/cull/email-cull.service';
import { ScannerService } from '../src/cull/scanner.service';
import { FixtureGmailAdapter } from '../src/gmail/fixture-gmail.adapter';
import { FixtureSpamScorer } from '../src/scoring/fixture-spam-scorer';

/**
 * The scanner CLI — proposes the fixture inbox as cull candidates. The proposal
 * logic lives in `ScannerService` (shared with the in-process POST /scan
 * endpoint); this entrypoint just constructs the POJOs and delegates.
 *
 * NB: this CLI builds an `EmailCullService` WITHOUT an emitter, so a CLI scan
 * does not stream `scan.created` over SSE — the in-process
 * `POST /api/email-cull/scan` is the SSE-correct path.
 */
async function main(): Promise<void> {
  const cfg = loadDynamoConfig();
  const doc = makeDocClient(makeDynamoClient(cfg));
  const secret = process.env.THREAD_TOKEN_SECRET ?? 'dev-thread-token-secret';

  const gmail = new FixtureGmailAdapter(doc, cfg, secret);
  const repo = new EmailCullRepository(doc, cfg);
  const criteria = new CriteriaService(join(process.cwd(), 'fixtures', 'criteria.example.md'));
  const service = new EmailCullService(repo, criteria, new SystemClock(), secret);

  const res = await new ScannerService(
    gmail,
    service,
    secret,
    new FixtureSpamScorer(),
    criteria,
  ).scan();
  console.log(`Scan ${res.scanId}: proposed ${res.stored} candidate(s).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

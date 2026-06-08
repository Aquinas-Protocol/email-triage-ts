import { SystemClock } from '../common/clock';
import { EmailCullRepository } from '../cull/email-cull.repository';
import { loadDynamoConfig } from '../dynamo/config';
import { makeDocClient, makeDynamoClient } from '../dynamo/client';
import { FixtureGmailAdapter } from '../gmail/fixture-gmail.adapter';
import { ApplyEvent } from './apply-event';
import { applyScan } from './apply-scan';

/**
 * Standalone apply worker, spawned per scan by LocalSubprocessApplyRunner.
 * Emits JSONL progress on stdout (the parent bridges it to SSE). Runs in its own
 * process so a crash here can never take down the API.
 */
function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const scanId = argValue('--scan-id');
  if (!scanId) {
    console.error('apply.main: missing --scan-id');
    process.exit(2);
  }

  const cfg = loadDynamoConfig();
  const doc = makeDocClient(makeDynamoClient(cfg));
  const secret = process.env.THREAD_TOKEN_SECRET ?? 'dev-thread-token-secret';
  const repo = new EmailCullRepository(doc, cfg);
  const gmail = new FixtureGmailAdapter(doc, cfg, secret);

  const sink = (e: ApplyEvent): void => {
    process.stdout.write(`${JSON.stringify(e)}\n`);
  };
  await applyScan({ repo, gmail, clock: new SystemClock() }, scanId, sink);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

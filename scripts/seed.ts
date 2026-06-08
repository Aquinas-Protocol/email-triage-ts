import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadDynamoConfig } from '../src/dynamo/config';
import { makeDocClient, makeDynamoClient } from '../src/dynamo/client';
import { FixtureGmailAdapter } from '../src/gmail/fixture-gmail.adapter';
import { GmailThread } from '../src/gmail/gmail.port';

/** Load the fixture inbox into the FixtureGmail table. */
async function main(): Promise<void> {
  const cfg = loadDynamoConfig();
  const doc = makeDocClient(makeDynamoClient(cfg));
  const secret = process.env.THREAD_TOKEN_SECRET ?? 'dev-thread-token-secret';
  const gmail = new FixtureGmailAdapter(doc, cfg, secret);

  const threads: GmailThread[] = JSON.parse(
    readFileSync(join(process.cwd(), 'fixtures', 'threads.example.json'), 'utf8'),
  );
  for (const t of threads) await gmail.putThread(t);
  console.log(`Seeded ${threads.length} fixture thread(s) into ${cfg.tables.fixtureGmail}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

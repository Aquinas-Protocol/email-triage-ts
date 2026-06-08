import { loadDynamoConfig } from '../src/dynamo/config';
import { makeDynamoClient } from '../src/dynamo/client';
import { createTables } from '../src/dynamo/tables';

async function main(): Promise<void> {
  const cfg = loadDynamoConfig();
  const client = makeDynamoClient(cfg);
  const created = await createTables(client, cfg);
  client.destroy();
  console.log(
    created.length
      ? `Created table(s): ${created.join(', ')}`
      : 'Tables already exist — nothing to do.',
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

import { DynamoDBClient, ListTablesCommand } from '@aws-sdk/client-dynamodb';
import DynamoDbLocal from 'dynamodb-local';
import { loadDynamoConfig } from '../src/dynamo/config';
import { makeDynamoClient } from '../src/dynamo/client';
import { createTables } from '../src/dynamo/tables';

const PORT = Number(process.env.DYNAMODB_PORT ?? 8000);

async function isUp(endpoint: string, region: string): Promise<boolean> {
  const probe = new DynamoDBClient({
    endpoint,
    region,
    maxAttempts: 1,
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });
  try {
    await probe.send(new ListTablesCommand({}));
    return true;
  } catch {
    return false;
  } finally {
    probe.destroy();
  }
}

/**
 * Bring up DynamoDB Local for the test run. If an instance is already reachable
 * (e.g. docker-compose, or `npm run db:start`), reuse it; otherwise launch the
 * JAR. Either way, ensure the tables exist. Teardown only stops what we
 * launched (the `dynamodb-local` module cache is shared with the teardown file).
 */
export default async function globalSetup(): Promise<void> {
  process.env.DYNAMODB_ENDPOINT = process.env.DYNAMODB_ENDPOINT ?? `http://localhost:${PORT}`;
  const cfg = loadDynamoConfig();

  if (!(await isUp(cfg.endpoint, cfg.region))) {
    await DynamoDbLocal.launch(PORT, null, ['-inMemory', '-sharedDb']);
    const deadline = Date.now() + 30_000;
    while (!(await isUp(cfg.endpoint, cfg.region))) {
      if (Date.now() > deadline) {
        throw new Error('DynamoDB Local did not become reachable within 30s');
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  const client = makeDynamoClient(cfg);
  await createTables(client, cfg);
  client.destroy();
}

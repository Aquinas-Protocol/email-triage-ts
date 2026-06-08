import {
  CreateTableCommand,
  type CreateTableCommandInput,
  DeleteTableCommand,
  DynamoDBClient,
  ResourceInUseException,
  ResourceNotFoundException,
  waitUntilTableExists,
  waitUntilTableNotExists,
} from '@aws-sdk/client-dynamodb';
import { DynamoConfig } from './config';

/**
 * `EmailCull` — single-table design.
 *   pk = SCAN#<scanId>, sk = META | CAND#<candidateId>
 *   GSI1 (sparse, META-only): gsi1pk = "SCAN", gsi1sk = <startedAt>#<scanId>
 *     INCLUDE {status, startedAt, candidateCount} — right-sized for list/expire.
 */
export function emailCullTableInput(name: string): CreateTableCommandInput {
  return {
    TableName: name,
    BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [
      { AttributeName: 'pk', AttributeType: 'S' },
      { AttributeName: 'sk', AttributeType: 'S' },
      { AttributeName: 'gsi1pk', AttributeType: 'S' },
      { AttributeName: 'gsi1sk', AttributeType: 'S' },
    ],
    KeySchema: [
      { AttributeName: 'pk', KeyType: 'HASH' },
      { AttributeName: 'sk', KeyType: 'RANGE' },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: 'gsi1',
        KeySchema: [
          { AttributeName: 'gsi1pk', KeyType: 'HASH' },
          { AttributeName: 'gsi1sk', KeyType: 'RANGE' },
        ],
        Projection: {
          ProjectionType: 'INCLUDE',
          NonKeyAttributes: ['status', 'startedAt', 'candidateCount'],
        },
      },
    ],
  };
}

/** `FixtureGmail` — the fake external Gmail, shared across the API + apply worker. */
export function fixtureGmailTableInput(name: string): CreateTableCommandInput {
  return {
    TableName: name,
    BillingMode: 'PAY_PER_REQUEST',
    AttributeDefinitions: [{ AttributeName: 'pk', AttributeType: 'S' }],
    KeySchema: [{ AttributeName: 'pk', KeyType: 'HASH' }],
  };
}

function tableInputs(cfg: DynamoConfig): CreateTableCommandInput[] {
  return [emailCullTableInput(cfg.tables.emailCull), fixtureGmailTableInput(cfg.tables.fixtureGmail)];
}

/** Idempotent create — an already-existing table is a no-op, not an error. */
export async function createTables(client: DynamoDBClient, cfg: DynamoConfig): Promise<string[]> {
  const created: string[] = [];
  for (const input of tableInputs(cfg)) {
    try {
      await client.send(new CreateTableCommand(input));
      await waitUntilTableExists({ client, maxWaitTime: 10, minDelay: 1 }, { TableName: input.TableName });
      created.push(input.TableName!);
    } catch (e) {
      if (e instanceof ResourceInUseException) continue;
      throw e;
    }
  }
  return created;
}

export async function deleteTables(client: DynamoDBClient, cfg: DynamoConfig): Promise<void> {
  for (const name of [cfg.tables.emailCull, cfg.tables.fixtureGmail]) {
    try {
      await client.send(new DeleteTableCommand({ TableName: name }));
      await waitUntilTableNotExists({ client, maxWaitTime: 10, minDelay: 1 }, { TableName: name });
    } catch (e) {
      if (!(e instanceof ResourceNotFoundException)) throw e;
    }
  }
}

/** Drop + recreate — used by tests to get a clean slate between cases. */
export async function recreateTables(client: DynamoDBClient, cfg: DynamoConfig): Promise<void> {
  await deleteTables(client, cfg);
  await createTables(client, cfg);
}

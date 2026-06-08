import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { DynamoConfig } from './config';

/**
 * Low-level client. DynamoDB Local ignores credentials but the SDK still
 * requires some to be present, hence the static `local`/`local` pair.
 */
export function makeDynamoClient(cfg: DynamoConfig): DynamoDBClient {
  return new DynamoDBClient({
    region: cfg.region,
    endpoint: cfg.endpoint,
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });
}

/**
 * Document client — the marshalling-free surface the repository uses.
 * `removeUndefinedValues` lets optional fields be omitted by simply leaving
 * them `undefined` instead of branching at every write site.
 */
export function makeDocClient(client: DynamoDBClient): DynamoDBDocumentClient {
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });
}

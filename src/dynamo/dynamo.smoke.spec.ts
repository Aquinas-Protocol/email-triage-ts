import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { loadDynamoConfig } from './config';
import { makeDocClient, makeDynamoClient } from './client';

/**
 * Proves the DynamoDB Local harness end-to-end: global-setup launched (or
 * reused) the DB and created the tables; here we round-trip an item.
 */
describe('DynamoDB Local harness', () => {
  const cfg = loadDynamoConfig();
  const client = makeDynamoClient(cfg);
  const doc = makeDocClient(client);

  afterAll(() => client.destroy());

  it('put/get round-trips an item on the EmailCull table', async () => {
    const key = { pk: 'SCAN#smoke', sk: 'META' };
    await doc.send(new PutCommand({ TableName: cfg.tables.emailCull, Item: { ...key, status: 'pending' } }));
    const { Item } = await doc.send(new GetCommand({ TableName: cfg.tables.emailCull, Key: key }));
    expect(Item?.status).toBe('pending');
  });
});

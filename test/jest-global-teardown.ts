import DynamoDbLocal from 'dynamodb-local';

const PORT = Number(process.env.DYNAMODB_PORT ?? 8000);

/**
 * Stop the DynamoDB Local instance launched in global-setup. `stop` is a no-op
 * if we reused an externally-managed DB (this module shares the
 * `dynamodb-local` cache with global-setup, so it knows whether we launched it).
 */
export default async function globalTeardown(): Promise<void> {
  try {
    DynamoDbLocal.stop(PORT);
  } catch {
    /* nothing we launched */
  }
}

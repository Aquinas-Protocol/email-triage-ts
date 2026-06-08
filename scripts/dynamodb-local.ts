import DynamoDbLocal from 'dynamodb-local';

/**
 * Foreground launcher for AWS DynamoDB Local — the no-Docker equivalent of
 * `docker-compose up`. Requires Java on PATH. Run in one terminal, then
 * `npm run create-table` + `npm run start:dev` in another.
 */
const port = Number(process.env.DYNAMODB_PORT ?? 8000);

async function main(): Promise<void> {
  await DynamoDbLocal.launch(port, null, ['-inMemory', '-sharedDb']);
  console.log(`DynamoDB Local on http://localhost:${port} (-inMemory -sharedDb). Ctrl+C to stop.`);
  process.on('SIGINT', () => {
    DynamoDbLocal.stop(port);
    process.exit(0);
  });
  await new Promise(() => {}); // keep the process (and the launched JVM) alive
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

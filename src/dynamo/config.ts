export interface DynamoConfig {
  endpoint: string;
  region: string;
  tables: { emailCull: string; fixtureGmail: string };
}

/**
 * Resolve DynamoDB config from the environment. The endpoint points at DynamoDB
 * Local (docker-compose or the JAR) in Phase 1; in Phase 2 it is left unset so
 * the SDK targets real AWS DynamoDB.
 */
export function loadDynamoConfig(): DynamoConfig {
  return {
    endpoint: process.env.DYNAMODB_ENDPOINT ?? 'http://localhost:8000',
    region: process.env.AWS_REGION ?? 'local',
    tables: {
      emailCull: process.env.TABLE_EMAIL_CULL ?? 'EmailCull',
      fixtureGmail: process.env.TABLE_FIXTURE_GMAIL ?? 'FixtureGmail',
    },
  };
}

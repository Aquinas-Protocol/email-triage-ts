/**
 * Minimal type shim for the untyped `dynamodb-local` package (used in place of
 * docker-compose on machines without Docker; launches the real AWS DynamoDB
 * Local JAR, which requires Java on PATH).
 */
declare module 'dynamodb-local' {
  const DynamoDbLocal: {
    launch(
      port: number,
      dbPath?: string | null,
      additionalArgs?: string[],
      verbose?: boolean,
      detached?: boolean,
    ): Promise<unknown>;
    stop(port: number): void;
    relaunch(port: number, ...args: unknown[]): Promise<unknown>;
    configureInstaller(opts: { installPath?: string; downloadUrl?: string }): void;
  };
  export default DynamoDbLocal;
}

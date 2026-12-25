export function assertDedicatedTestDatabase(
  testDatabaseUrl: string | undefined,
  databaseUrl?: string,
): void {
  if (!testDatabaseUrl) {
    throw new Error(
      'TEST_DATABASE_URL is required; integration tests will not use DATABASE_URL implicitly.',
    );
  }

  let testDatabase: URL;
  try {
    testDatabase = new URL(testDatabaseUrl);
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (testDatabase.protocol !== 'postgres:' && testDatabase.protocol !== 'postgresql:') {
    throw new Error('TEST_DATABASE_URL must use PostgreSQL.');
  }

  const databaseName = decodeURIComponent(testDatabase.pathname.replace(/^\/+/, ''));
  if (!/(^|[-_])test($|[-_])/i.test(databaseName)) {
    throw new Error(
      'TEST_DATABASE_URL database name must contain a distinct "test" segment.',
    );
  }
  if (
    /(^|[-_.])(prod|production|live)([-_.]|$)/i.test(
      `${testDatabase.hostname}-${databaseName}`,
    )
  ) {
    throw new Error('TEST_DATABASE_URL must not point to a production database.');
  }

  if (databaseUrl) {
    const development = new URL(databaseUrl);
    const developmentName = decodeURIComponent(
      development.pathname.replace(/^\/+/, ''),
    );
    if (
      testDatabase.protocol === development.protocol &&
      testDatabase.hostname === development.hostname &&
      testDatabase.port === development.port &&
      databaseName.toLowerCase() === developmentName.toLowerCase()
    ) {
      throw new Error('TEST_DATABASE_URL must not identify the configured DATABASE_URL.');
    }
  }
}

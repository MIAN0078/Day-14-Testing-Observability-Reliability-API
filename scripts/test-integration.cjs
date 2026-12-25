const { spawnSync } = require('node:child_process');
const path = require('node:path');
require('ts-node/register');
require('dotenv').config();
const { assertDedicatedTestDatabase } = require('../test/database-safety');

function configureTestDatabase() {
  const configuredDatabaseUrl = process.env.DATABASE_URL;
  assertDedicatedTestDatabase(
    process.env.TEST_DATABASE_URL,
    configuredDatabaseUrl,
  );
  process.env.TEST_RUNNER_ORIGINAL_DATABASE_URL = configuredDatabaseUrl ?? '';
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.JWT_SECRET ??= 'integration-test-secret-not-for-production-123456';
  process.env.REDIS_URL ??= 'redis://localhost:56384';
}

function runNode(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], {
    stdio: 'inherit',
    env: process.env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

configureTestDatabase();
const prismaCli = path.join(__dirname, '..', 'node_modules', 'prisma', 'build', 'index.js');
runNode(prismaCli, ['migrate', 'deploy']);
runNode(path.join(__dirname, '..', 'node_modules', 'jest', 'bin', 'jest.js'), [
  '--config',
  'jest.integration.config.cjs',
  '--runInBand',
]);

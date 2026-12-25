import { assertDedicatedTestDatabase } from './database-safety';

describe('integration database safety guard', () => {
  it('requires an explicitly named test database', () => {
    expect(() => assertDedicatedTestDatabase(undefined)).toThrow(
      'TEST_DATABASE_URL is required',
    );
    expect(() =>
      assertDedicatedTestDatabase('postgresql://localhost/app_dev'),
    ).toThrow('distinct "test" segment');
  });

  it('rejects production targets and reuse of the configured database', () => {
    expect(() =>
      assertDedicatedTestDatabase('postgresql://prod-db/app_test'),
    ).toThrow('production database');
    expect(() =>
      assertDedicatedTestDatabase(
        'postgresql://localhost/day14_test',
        'postgresql://localhost/DAY14_TEST',
      ),
    ).toThrow('must not identify');
  });

  it('accepts a distinct PostgreSQL test database', () => {
    expect(() =>
      assertDedicatedTestDatabase(
        'postgresql://localhost/day14_test',
        'postgresql://localhost/day14_dev',
      ),
    ).not.toThrow();
  });
});

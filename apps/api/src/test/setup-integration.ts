// Set test env BEFORE any module that calls loadEnv() is imported.
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'integration-access-secret-1234567890';
process.env.JWT_REFRESH_SECRET = 'integration-refresh-secret-1234567890';
process.env.SIGNED_URL_SECRET = 'integration-signed-url-secret-1234567890';
process.env.MAILER_DRIVER = 'console';
process.env.APP_BASE_URL = 'http://localhost:5173';

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'postgresql://visitorapp:visitorapp@localhost:5433/visitorapp_test';
}

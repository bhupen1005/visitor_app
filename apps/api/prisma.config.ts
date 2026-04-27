import path from 'node:path';
import fs from 'node:fs';
import { defineConfig } from 'prisma/config';

// prisma.config.ts disables Prisma's automatic .env loading.
// Re-enable it manually so `pnpm prisma:migrate:deploy` etc. just work.
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/i);
    if (!m) continue;
    const [, key, rawValue] = m;
    if (!key) continue;
    const value = rawValue?.replace(/^["'](.*)["']$/, '$1') ?? '';
    if (!process.env[key]) process.env[key] = value;
  }
}

export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  migrations: {
    seed: 'tsx prisma/seed.ts',
  },
});

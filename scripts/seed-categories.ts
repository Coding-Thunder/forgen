import 'dotenv/config';
import mongoose from 'mongoose';
import { ensureGlobalCategories } from '../src/modules/catalogue/service';

async function main() {
  await ensureGlobalCategories();
  process.stdout.write(JSON.stringify({ ok: true, action: 'seed_categories' }) + '\n');
  await mongoose.disconnect();
}

main().catch((err: unknown) => {
  process.stderr.write(`${JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'seed failed' })}\n`);
  process.exit(1);
});

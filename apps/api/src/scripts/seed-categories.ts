import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
import mongoose from 'mongoose';
import { INITIAL_CATEGORY_DEFINITIONS } from '@forge/shared';
import { Category, CategorySchema } from '../modules/catalogue/schemas/category.schema';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env'), override: false });
dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: false });

async function main() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    throw new Error('MONGODB_URI is required.');
  }

  await mongoose.connect(mongoUri);
  try {
    const CategoryModel = mongoose.model(Category.name, CategorySchema);
    const ops = INITIAL_CATEGORY_DEFINITIONS.map((def) => ({
      updateOne: {
        filter: { tenantId: null, slug: def.slug },
        update: {
          $setOnInsert: {
            tenantId: null,
            slug: def.slug,
            name: def.name,
            pipelineType: def.pipelineType,
            sortOrder: def.sortOrder,
            active: true,
          },
        },
        upsert: true,
      },
    }));

    const result = await CategoryModel.bulkWrite(ops);
    process.stdout.write(
      JSON.stringify({
        ok: true,
        action: 'seed_categories',
        upsertedCount: result.upsertedCount,
        matchedCount: result.matchedCount,
      }) + '\n',
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : 'Seed failed';
  process.stderr.write(`${JSON.stringify({ ok: false, error: msg })}\n`);
  process.exit(1);
});

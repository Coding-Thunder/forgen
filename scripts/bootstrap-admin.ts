import 'dotenv/config';
import mongoose from 'mongoose';
import { USER_STATUSES } from '@forge/shared';
import { getUserModel } from '../src/modules/auth/user.model';
import { connectMongo } from '../src/server/database/mongo';
import { hashPassword } from '../src/server/security/crypto';

async function main() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  const name = process.env.ADMIN_BOOTSTRAP_NAME?.trim() || 'Platform Admin';

  if (!email || !password) {
    throw new Error('ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD are required.');
  }
  if (password.length < 14) {
    throw new Error('ADMIN_BOOTSTRAP_PASSWORD must be at least 14 characters.');
  }

  await connectMongo();
  try {
    const passwordHash = await hashPassword(password);
    const result = await getUserModel()
      .findOneAndUpdate(
        { email },
        {
          $set: { name, passwordHash, status: USER_STATUSES.ACTIVE, isPlatformAdmin: true },
          $inc: { tokenVersion: 1 },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .exec();
    process.stdout.write(
      JSON.stringify({ ok: true, action: 'bootstrap_admin', userId: result._id.toString(), email: result.email }) + '\n',
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`${JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'bootstrap failed' })}\n`);
  process.exit(1);
});

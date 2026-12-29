import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
import mongoose from 'mongoose';
import { USER_STATUSES } from '@forge/shared';
import { hashPassword } from '../common/crypto.util';
import { User, UserSchema } from '../modules/auth/schemas/user.schema';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env'), override: false });
dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: false });

async function main() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  const name = process.env.ADMIN_BOOTSTRAP_NAME?.trim() || 'Platform Admin';

  if (!mongoUri || !email || !password) {
    throw new Error(
      'MONGODB_URI, ADMIN_BOOTSTRAP_EMAIL, and ADMIN_BOOTSTRAP_PASSWORD are required.',
    );
  }
  if (password.length < 14) {
    throw new Error('ADMIN_BOOTSTRAP_PASSWORD must be at least 14 characters.');
  }

  await mongoose.connect(mongoUri);
  try {
    const UserModel = mongoose.model(User.name, UserSchema);
    const passwordHash = await hashPassword(password);
    const result = await UserModel.findOneAndUpdate(
      { email },
      {
        $set: {
          name,
          passwordHash,
          status: USER_STATUSES.ACTIVE,
          isPlatformAdmin: true,
        },
        $inc: { tokenVersion: 1 },
      },
      { upsert: true, returnDocument: 'after' },
    ).exec();

    process.stdout.write(
      JSON.stringify({
        ok: true,
        action: 'bootstrap_admin',
        userId: result._id.toString(),
        email: result.email,
      }) + '\n',
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : 'Bootstrap failed';
  process.stderr.write(`${JSON.stringify({ ok: false, error: msg })}\n`);
  process.exit(1);
});

import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { getReadinessHealth } from '@/modules/admin/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withApiHandler(
  async (_req, { requestId }) => jsonOk(await getReadinessHealth(), requestId),
  { skipRateLimit: true },
);

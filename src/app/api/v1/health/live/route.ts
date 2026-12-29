import { jsonOk, withApiHandler } from '@/lib/http/handler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withApiHandler(
  async (_req, { requestId }) =>
    jsonOk(
      {
        status: 'ok',
        service: 'forge-nextjs',
        version: '0.2.0',
        uptimeSeconds: Math.floor(process.uptime()),
      },
      requestId,
    ),
  { skipRateLimit: true },
);

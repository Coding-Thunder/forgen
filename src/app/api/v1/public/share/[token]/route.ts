import { jsonOk, withApiHandler } from '@/lib/http/handler';
import { getSharedVisualization } from '@/modules/visualizations/service';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ token: string }>(
  async (_req, { requestId }, { token }) => {
    const shared = await getSharedVisualization(token);
    return jsonOk(
      {
        id: shared.id,
        pipelineUsed: shared.pipelineUsed,
        provider: shared.provider,
        model: shared.model,
        disclaimerKey: shared.disclaimerKey,
        expiresAt: shared.expiresAt,
      },
      requestId,
    );
  },
);

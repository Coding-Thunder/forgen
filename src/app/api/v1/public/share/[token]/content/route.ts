import { binaryResponse, withApiHandler } from '@/lib/http/handler';
import { getSharedVisualization } from '@/modules/visualizations/service';
import { getStorageProvider } from '@/server/storage';

export const runtime = 'nodejs';

export const GET = withApiHandler<{ token: string }>(
  async (_req, { requestId }, { token }) => {
    const shared = await getSharedVisualization(token);
    const res = await getStorageProvider().getObject(shared.tenantId, shared.storageKey);
    return binaryResponse(res.bytes, res.meta.mimeType, 'public, max-age=300', requestId);
  },
);

import { ASSET_KINDS, type AssetKind } from '@forge/shared';
import { extractUploadedFile, jsonOk, withApiHandler } from '@/lib/http/handler';
import { uploadProductAsset } from '@/modules/catalogue/service';
import { resolveTenantContext } from '@/server/security/tenant-context';

export const runtime = 'nodejs';

export const POST = withApiHandler<{ productId: string }>(
  async (req, { requestId }, { productId }) => {
    const ctx = await resolveTenantContext(req, { requiredPermissions: ['assets:write'], allowApiKey: true });
    const file = await extractUploadedFile(req, 'file');
    return jsonOk(
      await uploadProductAsset(ctx, productId, file, ASSET_KINDS.HERO as AssetKind, requestId),
      requestId,
      201,
    );
  },
);

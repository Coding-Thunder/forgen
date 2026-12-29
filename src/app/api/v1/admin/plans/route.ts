import { jsonOk, parseJsonBody, withApiHandler } from '@/lib/http/handler';
import { createPlanSchema } from '@/lib/validation/schemas';
import { createPlan, listPlans } from '@/modules/admin/service';
import { requireAdminAuth } from '@/modules/auth/service';

export const runtime = 'nodejs';

export const GET = withApiHandler(async (req, { requestId }) => {
  await requireAdminAuth(req);
  return jsonOk(await listPlans(), requestId);
});

export const POST = withApiHandler(async (req, { requestId }) => {
  const admin = await requireAdminAuth(req);
  const dto = await parseJsonBody(req, createPlanSchema);
  return jsonOk(await createPlan(admin.sub, dto, requestId), requestId, 201);
});

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { fulfillReferralReward } from '../../shared/referralFulfillment.ts';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me().catch(() => null);
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (String(user.role || '').toLowerCase() !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
  return await fulfillReferralReward(base44, await req.json().catch(() => ({})));
});

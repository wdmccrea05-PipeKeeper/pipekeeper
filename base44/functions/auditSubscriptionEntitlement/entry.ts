import { createClientFromRequest } from 'npm:@base44/sdk@0.8.46';
import { fetchAllEntitiesServer } from '../../shared/fetchAllEntitiesServer.ts';
import { auditSubscriptionEntitlements } from '../../shared/subscriptionEntitlementAudit.ts';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return Response.json({ error: 'method_not_allowed' }, { status: 405 });
  try {
    const client = createClientFromRequest(req);
    const caller = await client.auth.me().catch(() => null);
    if (!caller) return Response.json({ error: 'authentication_required' }, { status: 401 });
    if (caller.role !== 'admin') return Response.json({ error: 'admin_required' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const entities = client.asServiceRole.entities;
    let subscriptions, contracts, entitlements;
    if (body.scope === 'event') {
      if (typeof body.subscription_id !== 'string' || !body.subscription_id.trim() || body.subscription_id.length > 200) {
        return Response.json({ error: 'invalid_subscription_id' }, { status: 400 });
      }
      const subscription = await entities.Subscription.get(body.subscription_id);
      subscriptions = [subscription];
      const owner = subscription?.user_id;
      [contracts, entitlements] = owner
        ? await Promise.all([
          fetchAllEntitiesServer(entities.ActiveContract, { user_id: owner }),
          fetchAllEntitiesServer(entities.UserEntitlement, { user_id: owner }),
        ])
        : [[], []];
    } else if (body.scope === 'nightly') {
      [subscriptions, contracts, entitlements] = await Promise.all([
        fetchAllEntitiesServer(entities.Subscription, {}),
        fetchAllEntitiesServer(entities.ActiveContract, {}),
        fetchAllEntitiesServer(entities.UserEntitlement, {}),
      ]);
    } else {
      return Response.json({ error: 'invalid_scope' }, { status: 400 });
    }
    // Aggregate only: no user identifiers, payment details, provider calls or record writes.
    return Response.json({ ok: true, readOnly: true, ...auditSubscriptionEntitlements(subscriptions, contracts, entitlements) });
  } catch {
    return Response.json({ error: 'audit_unavailable' }, { status: 500 });
  }
});

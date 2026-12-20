import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { getStripeClient } from "../../../shared/getStripeClient.ts";

function json(status: number, body: any) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  try {
    const base44 = createClientFromRequest(req);
    const caller = await base44.auth.me().catch(() => null);
    if (!caller) return Response.json({ error: 'Authentication required' }, { status: 401 });
    if (caller.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });
    const { stripe, meta } = await getStripeClient(req);
    const balance = await stripe.balance.retrieve();
    return json(200, {
      ok: true,
      environment: meta.environment,
      source: meta.source,
      configured: true,
      apiReachable: true,
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    return json(200, {
      ok: false,
      error: String(e?.message || e),
      timestamp: new Date().toISOString(),
    });
  }
});
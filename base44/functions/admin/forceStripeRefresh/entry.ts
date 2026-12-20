import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { getStripeSecretKey } from "../../../shared/getStripeClient.ts";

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
    const meta = await getStripeSecretKey(req);
    return json(200, {
      ok: true,
      source: meta.source,
      configured: true,
      environment: meta.environment,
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
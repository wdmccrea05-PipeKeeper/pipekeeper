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
    
    // Extract prefix from masked key
    const masked = meta.masked || "";
    const prefix = masked.split("_")[0] || "unknown";
    
    return json(200, {
      ok: true,
      present: true,
      prefix,
      configured: true,
      environment: meta.environment,
      source: meta.source,
      length: meta.keyLength || 0,
      timestamp: new Date().toISOString(),
      looksExpired: masked.toLowerCase().includes("expired") || masked.toLowerCase().includes("revoked"),
    });
  } catch (e) {
    return json(200, {
      ok: false,
      present: false,
      prefix: "missing",
      error: String(e?.message || e),
      timestamp: new Date().toISOString(),
    });
  }
});
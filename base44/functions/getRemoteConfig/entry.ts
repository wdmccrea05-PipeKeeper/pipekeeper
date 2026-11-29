// Get RemoteConfig value - callable function
import { createClientFromRequest } from "npm:@base44/sdk@0.8.6";

const PUBLIC_BANNER_KEYS = new Set([
  "SUBSCRIPTION_BACKUP_MODE",
  "SUBSCRIPTION_STATUS_BANNER_ENABLED",
  "SUBSCRIPTION_STATUS_BANNER_TEXT",
]);

Deno.serve(async (req) => {
  try {
    const { key, environment = "live" } = await req.json();
    
    if (typeof key !== "string" || !PUBLIC_BANNER_KEYS.has(key) || environment !== "live") {
      return Response.json({ error: "Configuration key not available" }, { status: 403 });
    }

    const base44 = createClientFromRequest(req);
    const srv = base44.asServiceRole;

    const recs = await srv.entities.RemoteConfig.filter({
      key,
      environment,
      is_active: true
    });

    const rec0 = Array.isArray(recs) ? recs[0] : null;
    const value = rec0?.value ? String(rec0.value).trim() : "";

    return Response.json({ 
      value,
      source: value ? "remote" : "missing",
      found: !!value
    });
  } catch (e) {
    return Response.json({ error: String(e?.message || e) }, { status: 500 });
  }
});
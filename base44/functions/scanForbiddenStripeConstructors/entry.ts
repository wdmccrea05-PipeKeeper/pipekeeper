import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
// Scan for forbidden Stripe constructors - callable function
Deno.serve(async (req) => {
    const base44 = createClientFromRequest(req);
    const caller = await base44.auth.me().catch(() => null);
    if (!caller) return Response.json({ error: 'Authentication required' }, { status: 401 });
    if (caller.role !== 'admin') return Response.json({ error: 'Admin access required' }, { status: 403 });

  const forbidden: string[] = [];
  try {
    for await (const entry of Deno.readDir("./functions")) {
      await walkEntry(entry.name, forbidden);
    }
    return Response.json({ ok: true, forbidden });
  } catch (e) {
    return Response.json({ 
      ok: false, 
      error: String(e?.message || e), 
      forbidden: [] 
    }, { status: 500 });
  }
});

async function walkEntry(path: string, forbidden: string[]) {
  const full = `./functions/${path}`;
  const stat = await Deno.stat(full);

  if (stat.isDirectory) {
    for await (const entry of Deno.readDir(full)) {
      await walkEntry(`${path}/${entry.name}`, forbidden);
    }
    return;
  }

  if (!path.endsWith(".ts")) return;
  if (path.includes("getStripeClient.ts")) return;

  const text = await Deno.readTextFile(full);
  if (text.includes("new Stripe(")) {
    forbidden.push(path);
  }
}
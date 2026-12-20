/**
 * Backend handler for client error logging.
 * Stores error logs for observability and post-release diagnostics.
 */

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'Method not allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.email) return Response.json({ error: 'Authentication required' }, { status: 401 });
    const raw = await req.text();
    if (raw.length > 16000) return Response.json({ error: 'Payload too large' }, { status: 413 });
    const payload = JSON.parse(raw);
    const email = String(user.email).trim().toLowerCase();
    const recent = await base44.asServiceRole.entities.ClientErrorLog.count({
      userEmail: email, timestamp: { $gte: new Date(Date.now() - 60000).toISOString() },
    });
    if (recent >= 10) return Response.json({ error: 'Rate limit exceeded' }, { status: 429 });
    const redact = (value, max) => String(value || '').replace(/https?:\/\/[^\s]+/g, '[URL]').replace(/[\w.-]+@[\w.-]+\.\w+/g, '[EMAIL]').replace(/(?:Bearer\s+|sk_live_|sk_test_)[\w.-]+/gi, '[TOKEN]').slice(0, max);

    // Basic validation
    if (!payload.message || !payload.route) {
      return Response.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Store error log (if entity exists - optional)
    try {
      // Check if ClientErrorLog entity exists
      await base44.asServiceRole.entities.ClientErrorLog?.create({
        timestamp: new Date().toISOString(),
        message: redact(payload.message, 5000),
        stack: redact(payload.stack, 5000),
        route: redact(payload.route, 300),
        language: redact(payload.language, 32),
        userAgent: redact(payload.userAgent, 200),
        userEmail: email,
        context: redact(payload.context, 500),
      });
    } catch (err) {
      // Entity might not exist yet - just log to console
      console.warn('[logClientError] Could not store to database:', err?.message);
    }

    // Always log to Deno stdout for observability
    console.log(JSON.stringify({
      type: 'CLIENT_ERROR',
      timestamp: new Date().toISOString(),
      email: email,
      route: redact(payload.route, 300),
      language: redact(payload.language, 32),
      message: redact(payload.message, 200),
    }));

    return Response.json({ ok: true });
  } catch (error) {
    console.error('[logClientError] Handler failed:', error?.message);
    return Response.json({ error: error?.message }, { status: 500 });
  }
});
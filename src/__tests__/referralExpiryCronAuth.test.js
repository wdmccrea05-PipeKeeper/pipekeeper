import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
const endpoint = readFileSync('base44/functions/expireReferralEarnedAccess/entry.ts','utf8');
const workflow = JSON.parse(readFileSync('base44/workflows/Daily Referral Earned Access Expiry.jsonc','utf8'));
describe('referral expiry scheduler authorization', () => {
  it('rejects anonymous and non-admin callers before scoped expiry reads', () => {
    expect(endpoint).toContain("if (!user) return Response.json({ error: 'Authentication required' }");
    expect(endpoint).toContain("if (user.role !== 'admin')");
    expect(endpoint.indexOf("if (user.role !== 'admin')")).toBeLessThan(endpoint.indexOf('const activeRecords'));
  });
  it('uses the existing native scheduled workflow, not an unregistered shared secret', () => {
    expect(workflow.trigger.config.trigger_type).toBe('scheduled');
    expect(workflow.definition.do[0].run_function.with.function_name).toBe('expireReferralEarnedAccess');
    expect(endpoint).not.toContain('REFERRAL_EXPIRY_CRON_TOKEN');
    expect(existsSync('.github/workflows/expire-referral-access.yml')).toBe(false);
    expect(endpoint).toContain('await persistExpiryHealth(base44, now, 0, 0)');
  });
});

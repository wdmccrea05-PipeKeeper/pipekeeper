import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const entry = name => readFileSync('base44/functions/' + name + '/entry.ts', 'utf8');
const schema = name => JSON.parse(readFileSync('base44/entities/' + name + '.jsonc', 'utf8'));
describe('production access boundary repairs', () => {
  const adminFunctions = ['backfillStripeCustomers','computeEntitlementDrift','updateTobacconistKnowledge','logSubscriptionEvent','admin/forceStripeRefresh','admin/stripeRuntimeKey','admin/stripeForbiddenScan','auditCuratorArchitecture','auditCuratorDiagnosticReport','debugEntityCounts','publishGateDebug','publishGateConsoleCapture','scanForbiddenStripeConstructors','publishGateTest'];
  for (const name of adminFunctions) {
    it(name + ' authenticates and checks admin role', () => {
      const s = entry(name);
      expect(s).toContain('auth.me()');
      expect(s).toContain('status: 401');
      expect(s).toMatch(/(?:caller|user)\.role !== ['"]admin['"]/);
      expect(s).not.toMatch(/if\s*\(user\s*&&\s*user\.role/);
      expect(s).not.toContain("!user?.role === 'admin'");
    });
  }
  it('protects private valuation/inspection and like records', () => {
    for(const name of ['ValuationRecord','WineInspection','CommunityPostLike']) {
      expect(schema(name).rls.read.$or).toContainEqual({created_by_id:'{{user.id}}'});
    }
    const count = entry('getCommunityPostLikeCount');
    expect(count).toMatch(/if \(!user\?\.id\)/);
    expect(count).toContain('posts[0].is_hidden === true');
    expect(count).toContain('Response.json({ total })');
  });
  it('bounds and authenticates client-error writes', () => {
    expect(schema('ClientErrorLog').rls.read).toEqual({user_condition:{role:'admin'}});
    const src=entry('logClientError');
    expect(src).toContain('if (!user?.email)');
    expect(src).toContain('if (recent >= 10)');
    expect(src).not.toContain('userEmail: payload.userEmail');
  });
  it('requires ownership for referrer-side actions while debouncing anonymous click telemetry', () => {
    const src=entry('trackReferralClick');
    expect(src).toContain('caller.id !== program.user_id');
    expect(src).toContain('5 * 60 * 1000');
    expect(src.indexOf('caller.id !== program.user_id')).toBeLessThan(src.indexOf("if (channel === 'copy')"));
  });
  it('does not expose secret fragments in Stripe admin diagnostic responses', () => {
    for(const name of ['admin/stripeRuntimeKey','admin/forceStripeRefresh','admin/stripeForbiddenScan']) {
      expect(entry(name)).not.toMatch(/(?:masked|maskedKey): meta\.masked/);
    }
  });
  it('uses the correct app for the administrative smoke test', () => {
    const src=entry('publishGateTest');
    expect(src).toContain('preview-sandbox--694956e18d119cc497192525.base44.app');
    expect(src).not.toContain('preview-sandbox--8a55ff16cb73dd321783eefd093ae016');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { VERIFIED_LIVE_CATALOG, isValidLiveSalePrice } from '../../base44/shared/verifiedCheckoutCatalog.ts';
import { encodeReportBytes } from '../../base44/shared/encodeReportBytes.ts';
import { createReferralEarnedAccess } from '../../base44/shared/referralEarnedAccess.ts';
import { PLAN_CATALOG } from '../../base44/shared/productScopeResolver.ts';

const entry = name => readFileSync('base44/functions/' + name + '/entry.ts', 'utf8');
const schema = name => JSON.parse(readFileSync('base44/entities/' + name + '.jsonc', 'utf8'));
const fields = {
  Pipe: 'ownership_status storage_status image_source_type image_verified_by_user limited_run production_type rarity_score_override maker_status artisan_tier replacement_difficulty_override one_of_a_kind acquisition_price',
  Bottle: 'image_source_type image_verified_by_user estimated_value production_status value_source_notes availability_note manual_value_override valuation_notes replacement_difficulty edition initial_bottle_count allocated discontinued barcode',
  Wine: 'image_source_type image_verified_by_user rating drinking_window_start cellar_location country drinking_window_end manual_valuation_enabled',
  Cigar: 'market_comparable_count market_estimated_total_value market_valuation_source market_valuation_updated_at valuation_confidence market_replacement_cost_estimate market_estimated_unit_value market_valuation_confidence valuation_notes valuation_source',
};
describe('production readiness repairs', () => {
  for (const [name, keys] of Object.entries(fields)) {
    it(name + ' accepts every field previously discarded without making historical records invalid', () => {
      const s = schema(name);
      for (const key of keys.split(' ')) {
        expect(s.properties[key], key).toBeDefined();
        expect(s.required).not.toContain(key);
      }
      expect(s.rls.read.$or).toContainEqual({ created_by_id: '{{user.id}}' });
    });
  }
  it('keeps metrics table locked down and scopes server-role writes to the authenticated user', () => {
    expect(schema('DailyUserMetrics').rls.create).toEqual({user_condition: {role:'admin'}});
    const s = entry('logCuratorEvent');
    expect(s).toContain('const email = user.email.trim().toLowerCase()');
    expect(s).toContain('metricEntities.DailyUserMetrics.filter');
    expect(s).toContain('metricEntities.DailyUserMetrics.create');
    expect(s).not.toContain('const updates = { ...current }');
  });
  it('preserves every byte through the JSON-safe report transport', () => {
    const bytes = Uint8Array.from({length: 22000}, (_, i) => i % 256);
    expect(Uint8Array.from(atob(encodeReportBytes(bytes)), c => c.charCodeAt(0))).toEqual(bytes);
  });
  it('fails closed for public qualification, reward creation and expired access', () => {
    expect(entry('processReferralQualification')).toContain('status: 403');
    expect(entry('fulfillReferralReward')).toContain("!== 'admin'");
    const grant = entry('grantReferralEarnedAccess');
    expect(grant).not.toContain('ReferralEarnedAccess.create');
    expect(grant).toContain("record.status !== 'pending_module_selection'");
    expect(grant).toContain("sourceReward.status !== 'ready_to_apply'");
    expect(entry('syncAppleSubscriptionForMe')).toContain("authoritativeActive && verificationStatus === 'verified'");
    expect(entry('stripeWebhook')).toContain("session.payment_status === 'paid'");
  });
  it('creates only pending owner-bound access and records the reward for activation', async () => {
    const reward = { id:'r', user_id:'owner', user_email:'owner@example.com', status:'pending', months_granted:1, source_referral_event_id:'evt', reward_type:'free_month' };
    const create = vi.fn(async data => ({id:'access', ...data}));
    const update = vi.fn();
    const base44 = { asServiceRole: {entities:{
      ReferralReward:{ filter:vi.fn(async () => [reward]), update },
      ReferralEarnedAccess:{filter:vi.fn(async () => []), create},
    }}};
    const res = await createReferralEarnedAccess(base44, 'r');
    expect((await res.json()).requiresModuleSelection).toBe(true);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({user_id:'owner',module:null,status:'pending_module_selection',is_revenue:false}));
    expect(update).toHaveBeenCalledWith('r',expect.objectContaining({status:'ready_to_apply'}));
    reward.status='expired';
    expect((await createReferralEarnedAccess(base44,'r')).status).toBe(409);
    expect(create).toHaveBeenCalledTimes(1);
  });
  it('matches the published price book for all 14 plans', () => {
    expect(Object.keys(VERIFIED_LIVE_CATALOG).sort()).toEqual(Object.keys(PLAN_CATALOG).sort());
    for (const [key, info] of Object.entries(VERIFIED_LIVE_CATALOG)) {
      expect(info.amount, key).toBe(PLAN_CATALOG[key].display_price_cents);
      const price = { active:true, type:'recurring', currency:'usd', livemode:true, recurring:{interval:key.endsWith('_annual')?'year':'month', interval_count:1}, unit_amount:info.amount, product:info.product };
      expect(isValidLiveSalePrice(key,price),key).toBe(true);
      for (const mismatch of [{product:'other-product'},{unit_amount:info.amount+1},{livemode:false},{active:false},{currency:'eur'},{recurring:{interval:price.recurring.interval,interval_count:2}}]) {
        expect(isValidLiveSalePrice(key,{...price,...mismatch}),key).toBe(false);
      }
    }
  });
  it('applies exact-price verification in both checkout entrypoints before sessions are created', () => {
    for (const name of ['createCheckoutSession','createModuleCheckoutSession']) {
      const s = entry(name);
      expect(s).toContain('VERIFIED_LIVE_CATALOG');
      expect(s.indexOf('isValidLiveSalePrice(planKey,')).toBeLessThan(s.indexOf('stripe.checkout.sessions.create('));
    }
  });
});

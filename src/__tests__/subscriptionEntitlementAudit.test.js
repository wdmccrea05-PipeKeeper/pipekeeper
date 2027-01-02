import { describe, expect, it } from 'vitest';
import { auditSubscriptionEntitlements } from '../../base44/shared/subscriptionEntitlementAudit.ts';
const s = {id:'s',user_id:'u',provider:'stripe',provider_subscription_id:'p',status:'active'};
const c = {user_id:'u',provider:'stripe',provider_subscription_id:'p',status:'active',modules:['pipekeeper']};
const e = {user_id:'u',tier:'pro',has_access:true,modules:['pipekeeper'],pipekeeper:true};
describe('read-only subscription audit',()=>{
 it('certifies owner-matched contract and module access',()=>expect(auditSubscriptionEntitlements([s],[c],[e])).toMatchObject({healthy:1,needsReview:0,findings:{}}));
 it('does not borrow other users’ contracts',()=>expect(auditSubscriptionEntitlements([s],[{...c,user_id:'other'}],[e]).findings).toEqual({missing_current_contract:1}));
 it('does not assume access without entitlement',()=>expect(auditSubscriptionEntitlements([s],[c],[]).findings).toEqual({missing_pro_access:1}));
 it('flags missing purchased scopes and contradictory module flags',()=>{
  expect(auditSubscriptionEntitlements([s],[c],[{...e,modules:['winekeeper']}]).findings).toEqual({module_scope_mismatch:1});
  expect(auditSubscriptionEntitlements([s],[c],[{...e,pipekeeper:false}]).findings).toEqual({module_scope_mismatch:1});
 });
 it('does not treat an expired or cancelled subscription as active',()=>expect(auditSubscriptionEntitlements([{...s,status:'canceled'},{...s,current_period_end:'2000-01-01'}],[],[])).toMatchObject({activeScanned:0,needsReview:0}));
 it('flags incomplete owner and duplicate entitlement records without resolving by email',()=>{
  expect(auditSubscriptionEntitlements([{...s,user_id:null}],[c],[e]).findings).toEqual({missing_owner_id:1});
  expect(auditSubscriptionEntitlements([s],[c],[e,e]).findings).toEqual({duplicate_entitlement_records:1});
 });
});

// Read-only acceptance audit. An anomaly is review evidence, never authority to change access.
type Row = Record<string, any>;
const active = new Set(['active', 'trialing', 'trial', 'past_due']);
const modules = new Set(['pipekeeper', 'whiskeykeeper', 'cigarkeeper', 'winekeeper']);
const text = (value: unknown) => String(value ?? '').trim();
function isCurrent(status: unknown, end: unknown, now: number): boolean {
  const timestamp = Date.parse(text(end));
  return active.has(text(status).toLowerCase()) && (!Number.isFinite(timestamp) || timestamp > now);
}
function providerKey(row: Row): string {
  return text(row.provider).toLowerCase() + ':' + text(row.provider_subscription_id || row.stripe_subscription_id);
}
function indexByOwner(rows: Row[]): Map<string, Row[]> {
  const index = new Map<string, Row[]>();
  for (const row of rows) {
    const owner = text(row.user_id);
    if (!owner) continue;
    const values = index.get(owner) || [];
    values.push(row);
    index.set(owner, values);
  }
  return index;
}
export function auditSubscriptionEntitlements(subscriptions: Row[], contracts: Row[], entitlements: Row[], now = Date.now()) {
  const byContract = indexByOwner(contracts);
  const byEntitlement = indexByOwner(entitlements);
  const findings: Record<string, number> = {};
  let scanned = 0, activeScanned = 0, healthy = 0;
  const report = (reason: string) => { findings[reason] = (findings[reason] || 0) + 1; };
  for (const sub of subscriptions) {
    scanned++;
    if (!isCurrent(sub.status, sub.current_period_end || sub.trial_end_date, now)) continue;
    activeScanned++;
    const owner = text(sub.user_id);
    if (!owner) { report('missing_owner_id'); continue; }
    const key = providerKey(sub);
    const sameOwnerContracts = byContract.get(owner) || [];
    const matching = sameOwnerContracts.filter(c =>
      isCurrent(c.status, c.period_end, now) &&
      (text(c.source_subscription_id) === text(sub.id) ||
       (key.includes(':') && !key.endsWith(':') && providerKey(c) === key)));
    if (!matching.length) { report('missing_current_contract'); continue; }
    const access = byEntitlement.get(owner) || [];
    if (access.length > 1) { report('duplicate_entitlement_records'); continue; }
    const entitlement = access[0];
    if (!entitlement?.has_access || entitlement.tier !== 'pro') { report('missing_pro_access'); continue; }
    const expected = new Set(matching.flatMap(c => Array.isArray(c.modules) ? c.modules.map(text).filter(m => modules.has(m)) : []));
    if (!expected.size) { report('unresolved_module_scope'); continue; }
    const actual = new Set(Array.isArray(entitlement.modules) ? entitlement.modules.map(text) : []);
    if ([...expected].some(m => !actual.has(m) || entitlement[m] === false)) { report('module_scope_mismatch'); continue; }
    healthy++;
  }
  return { scanned, activeScanned, healthy, findings, needsReview: activeScanned - healthy };
}

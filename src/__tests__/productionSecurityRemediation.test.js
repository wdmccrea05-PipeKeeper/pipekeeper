import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { isModuleShared } from '../components/utils/communityPrivacy.jsx';
const read = (path) => fs.readFileSync(path, 'utf8');
const schema = (name) => JSON.parse(read('base44/entities/' + name + '.jsonc'));
describe('production security remediation', () => {
  it('all custom entities declare an access policy', () => {
    const files = fs.readdirSync('base44/entities').filter(f => f.endsWith('.jsonc') && f !== 'User.jsonc');
    for (const f of files) expect(JSON.parse(read('base44/entities/' + f)).rls, f).toBeTruthy();
  });
  it('protects collection ownership and billing writes', () => {
    for (const n of ['Pipe','TobaccoBlend','Cigar','Bottle','Wine']) expect(schema(n).rls.read.$or).toContainEqual({created_by_id:'{{user.id}}'});
    for (const n of ['Subscription','ActiveContract','UserEntitlement','Friendship']) expect(schema(n).rls.update).toEqual({user_condition:{role:'admin'}});
  });
  it('protects trial and entitlement fields', () => {
    for (const n of ['subscription_level','subscription_tier','pro_trial_ends_at','has_paid_access','entitlement_tier']) expect(schema('User').properties[n].rls.update.user_condition.collaborator_role).toBe('editor');
  });
  it('honors an explicit empty list of shared modules', () => expect(isModuleShared({shared_modules:[]},'pipekeeper')).toBe(false));
  it('routes community collections through the server and limits configuration keys', () => {
    expect(read('src/pages/PublicProfile.jsx')).not.toMatch(/entities\.(Pipe|TobaccoBlend|Bottle|SmokingLog|TastingLog)\.filter/);
    expect(read('base44/functions/communityAccess/entry.ts')).toContain('norm(link.recipient_email)!==viewer');
    expect(read('base44/functions/getRemoteConfig/entry.ts')).toContain('PUBLIC_BANNER_KEYS.has(key)');
  });
});

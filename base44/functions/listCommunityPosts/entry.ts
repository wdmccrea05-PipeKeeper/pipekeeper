import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { communityPostOwner, isCommunityPostVisible, isOwnCommunityPost, normalizeCommunityEmail, projectCommunityPost } from '../../shared/communityPostView.ts';

const PAGE_SIZE = 20;
const MAX_OFFSET = 100000;
const rows = (value: any) => Array.isArray(value) ? value : value?.items || [];
function response(status: number, value: unknown) {
  return Response.json(value, { status, headers: { 'cache-control': 'no-store' } });
}
Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return response(405, { error: 'method_not_allowed' });
  try {
    const client = createClientFromRequest(req);
    const user = await client.auth.me().catch(() => null);
    if (!user?.id || !user.email) return response(401, { error: 'authentication_required' });
    const body = await req.json().catch(() => ({}));
    const scope = body.scope === undefined ? 'all' : body.scope;
    const offset = body.cursor ?? 0;
    if (!['all','mine'].includes(scope) || !Number.isSafeInteger(offset) || offset < 0 || offset > MAX_OFFSET) {
      return response(400, { error: 'invalid_page' });
    }
    const entities = client.asServiceRole.entities;
    const query = scope === 'mine' ? { created_by_id: user.id } : { is_hidden: false };
    const batch = rows(await entities.CommunityPost.filter(query, '-created_date', PAGE_SIZE + 1, offset));
    const page = batch.slice(0, PAGE_SIZE);
    let allowed;
    if (scope === 'mine') {
      allowed = page.filter((post: any) => isOwnCommunityPost(post, user));
    } else {
      const emails = [...new Set([normalizeCommunityEmail(user.email), ...page.map(communityPostOwner)].filter(Boolean))];
      const profiles = new Map(await Promise.all(emails.map(async email => [email, rows(await entities.UserProfile.filter({ user_email: email }, '-updated_date', 1))[0]] as const)));
      const self = profiles.get(normalizeCommunityEmail(user.email));
      allowed = page.filter((post: any) => isCommunityPostVisible(post, user, self, profiles.get(communityPostOwner(post))));
    }
    const hasMore = batch.length > PAGE_SIZE && offset + PAGE_SIZE <= MAX_OFFSET;
    return response(200, { items: allowed.map((post: any) => projectCommunityPost(post,user)), next_cursor: hasMore ? offset + PAGE_SIZE : null, has_more: hasMore });
  } catch {
    return response(500, { error: 'feed_unavailable' });
  }
});

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user?.id) return Response.json({ error: 'Authentication required' }, { status: 401 });
    const { postId } = await req.json().catch(() => ({}));
    if (typeof postId !== 'string' || !postId || postId.length > 128) return Response.json({ error: 'Invalid post' }, { status: 400 });
    const posts = await base44.entities.CommunityPost.filter({ id: postId }, '-created_date', 1);
    if (!posts?.[0] || posts[0].is_hidden === true) return Response.json({ error: 'Post not found' }, { status: 404 });
    const total = await base44.asServiceRole.entities.CommunityPostLike.count({ post_id: postId });
    return Response.json({ total });
  } catch {
    return Response.json({ error: 'Could not load likes' }, { status: 500 });
  }
});

// Explicitly project the feed: never return owner identifiers or private collection IDs.
export const normalizeCommunityEmail = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : '';
export const communityPostOwner = (post: any) => normalizeCommunityEmail(post?.created_by);
export const isOwnCommunityPost = (post: any, user: any) => !!user?.id && (post?.created_by_id
  ? post.created_by_id === user.id
  : !!communityPostOwner(post) && communityPostOwner(post) === normalizeCommunityEmail(user.email));

export function safeCommunityName(value: unknown) {
  const name = typeof value === 'string' ? value.trim() : '';
  return name && !/[^\s@]+@[^\s@]+/.test(name) ? name.slice(0, 120) : 'Collector';
}

export function isCommunityPostVisible(post: any, user: any, self: any, ownerProfile: any) {
  if (!user?.id || !user?.email || !communityPostOwner(post) || post.is_hidden === true) return false;
  if (isOwnCommunityPost(post, user)) return true;
  const owner = communityPostOwner(post), viewer = normalizeCommunityEmail(user.email);
  return !(self?.blocked_users || []).map(normalizeCommunityEmail).includes(owner)
    && !(ownerProfile?.blocked_users || []).map(normalizeCommunityEmail).includes(viewer);
}

const DISPLAY_FIELDS = ['id', 'created_date', 'author_avatar', 'post_type', 'module_type', 'title', 'body', 'photos', 'record_name', 'is_hidden'];
export function projectCommunityPost(post: any, user: any) {
  const display = Object.fromEntries(DISPLAY_FIELDS.filter(key => post[key] !== undefined).map(key => [key, post[key]]));
  return { ...display, author_name: safeCommunityName(post.author_name), is_mine: isOwnCommunityPost(post,user) };
}

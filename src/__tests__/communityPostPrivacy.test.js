import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { communityPostOwner, isOwnCommunityPost, isCommunityPostVisible, safeCommunityName, projectCommunityPost } from '../../base44/shared/communityPostView.ts';

const author = {id:'owner-id',email:'owner@example.test'};
const viewer = {id:'viewer-id',email:'viewer@example.test'};
const post = {id:'post-id',created_by_id:author.id,created_by:author.email,author_email:author.email,author_name:'Collector One',body:'Hello',record_id:'private-record',is_hidden:false,updated_by:'internal',photos:[]};
const file = name => readFileSync(name, 'utf8');
describe('community post privacy', () => {
  it('projects only public post fields and server-derived ownership', () => {
    expect(projectCommunityPost(post,viewer)).toEqual({id:'post-id',author_name:'Collector One',body:'Hello',is_hidden:false,photos:[],is_mine:false});
    expect(projectCommunityPost(post,author).is_mine).toBe(true);
    expect(JSON.stringify(projectCommunityPost(post,viewer))).not.toContain('example.test');
  });
  it('does not trust client-controlled author_email or a mismatched creator identity', () => {
    const spoof = {...post,author_email:viewer.email};
    expect(communityPostOwner(spoof)).toBe(author.email);
    expect(isOwnCommunityPost(spoof,viewer)).toBe(false);
    expect(isOwnCommunityPost({...post,created_by_id:viewer.id},author)).toBe(false);
    expect(isOwnCommunityPost({author_email:author.email},author)).toBe(false);
    expect(isOwnCommunityPost({...post,created_by_id:undefined},author)).toBe(true);
  });
  it('redacts email-like display names and handles absent names', () => {
    expect(safeCommunityName('owner@example.test')).toBe('Collector');
    expect(safeCommunityName('Collector <owner@example.test>')).toBe('Collector');
    expect(safeCommunityName('')).toBe('Collector');
    expect(safeCommunityName(' Named collector ')).toBe('Named collector');
  });
  it('fails closed without an authenticated viewer or trusted owner and rejects hidden and blocked posts', () => {
    expect(isCommunityPostVisible(post,viewer,{},{})).toBe(true);
    expect(isCommunityPostVisible(post,null,{},{})).toBe(false);
    expect(isCommunityPostVisible({...post,created_by:''},viewer,{},{})).toBe(false);
    expect(isCommunityPostVisible({...post,is_hidden:true},viewer,{},{})).toBe(false);
    expect(isCommunityPostVisible(post,viewer,{blocked_users:['OWNER@example.test']},{})).toBe(false);
    expect(isCommunityPostVisible(post,viewer,{}, {blocked_users:['VIEWER@example.test']})).toBe(false);
  });
  it('restricts the raw entity, invokes the authenticated feed and never uses an author email for post comments', () => {
    const schema = JSON.parse(file('base44/entities/CommunityPost.jsonc'));
    expect(schema.rls.read.$or).toContainEqual({created_by_id:'{{user.id}}'});
    expect(schema.rls.create.$and).toContainEqual({'data.author_email':'{{user.email}}'});
    const feed = file('src/components/community/CommunityFeed.jsx');
    expect(feed).toContain("functions.invoke('listCommunityPosts'");
    expect(feed).not.toContain('entities.CommunityPost.filter');
    const backend = file('base44/functions/listCommunityPosts/entry.ts');
    expect(backend).toContain('!user?.id || !user.email');
    expect(backend).toContain('projectCommunityPost(post,user)');
    expect(backend).toContain("scope === 'mine' ? { created_by_id: user.id }");
    expect(file('src/components/community/PostCard.jsx')).not.toContain('post.author_email');
    expect(file('base44/functions/communityAccess/entry.ts')).toContain('owner = communityPostOwner(postRecord)');
    expect(file('base44/functions/communityAccess/entry.ts')).not.toContain('["id","commenter_email"');
  });
});

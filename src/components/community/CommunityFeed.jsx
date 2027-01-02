import React, { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw, Rss } from "lucide-react";
import { useTranslation } from "@/components/i18n/safeTranslation";
import PostComposer from "@/components/community/PostComposer";
import PostCard from "@/components/community/PostCard";

export default function CommunityFeed({ user, profile, friends = [] }) {
  const { t } = useTranslation();
  const [scope, setScope] = useState('all');
  const feed = useInfiniteQuery({
    queryKey: ['community-post-feed', user?.id, user?.email, scope],
    enabled: !!user?.id && !!user?.email,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const response = await base44.functions.invoke('listCommunityPosts', { scope, cursor: pageParam });
      const page = response?.data;
      if (!page || !Array.isArray(page.items) || page.error) throw new Error('feed_unavailable');
      return page;
    },
    getNextPageParam: (lastPage) => lastPage.has_more ? lastPage.next_cursor : undefined,
  });
  const posts = [...new Map((feed.data?.pages || []).flatMap(page => page.items).map(post => [post.id, post])).values()];
  const loading = feed.isPending || (feed.isFetching && !feed.isFetchingNextPage);
  const loadFirstPage = () => feed.refetch();
  const loadMore = () => feed.fetchNextPage();

  return (
    <div className="space-y-5">
      <PostComposer user={user} profile={profile} onPosted={loadFirstPage} />

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={scope === 'all' ? 'default' : 'outline'}
          onClick={() => setScope('all')}
        >
          {t('communityFeed.allPosts', 'Community')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={scope === 'mine' ? 'default' : 'outline'}
          onClick={() => setScope('mine')}
        >
          {t('communityFeed.myPosts', 'My posts')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="ml-auto text-[#E0D8C8]/70"
          onClick={loadFirstPage}
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} />
          {t('common.refresh')}
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-[#D4A574]" />
        </div>
      ) : feed.isError ? (
        <div role="alert" className="rounded-lg p-5 text-sm text-[#E0D8C8]">
          {t('communityFeed.loadFailed', 'Could not load community posts. Please refresh to try again.')}
        </div>
      ) : posts.length === 0 ? (
        <div
          className="rounded-lg p-8 text-center"
          style={{ background: 'rgba(45,48,50,0.6)', border: '1px solid rgba(120,90,65,0.25)' }}
        >
          <Rss className="w-8 h-8 mx-auto mb-3 text-[#D4A574]/70" />
          <p className="text-sm text-[#E0D8C8]/75">
            {scope === 'mine'
              ? t('communityFeed.emptyMine', "You haven't posted yet. Share your latest find above.")
              : t('communityFeed.emptyAll', 'No community posts yet. Be the first to share something.')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={user}
              friends={friends}
              onChanged={loadFirstPage}
            />
          ))}
        </div>
      )}
      {!loading && !feed.isError && feed.hasNextPage && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" onClick={loadMore} disabled={feed.isFetchingNextPage}>
            {feed.isFetchingNextPage && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {t('common.loadMore', 'Load more')}
          </Button>
        </div>
      )}
    </div>
  );
}
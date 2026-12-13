"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import PostGrid from "@/components/PostGrid";
import FeedPagination from "@/components/FeedPagination";
import { usePostFeed } from "@/lib/usePostFeed";
import ThreeColumnLayout from "@/components/ThreeColumnLayout";
import SuggestedUsers from "@/components/SuggestedUsers";
import TrendingHashtags from "@/components/TrendingHashtags";

export default function FeedPage() {
  const [viewerId, setViewerId] = useState<string | null>();
  const { data, loadMore, reload, loading } = usePostFeed(viewerId);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setViewerId(session?.user.id ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <ThreeColumnLayout
      rightColumn={
        <>
          <SuggestedUsers currentUserId={viewerId ?? null} />
          <TrendingHashtags />
        </>
      }
    >
      <div className="flex flex-col gap-6 pb-20 md:pb-0">
        <div>
          <h1 className="text-2xl font-heading font-bold text-heading">Explore</h1>
          <p className="text-sm text-gray-500 mt-1">Discover posts from developers around the world.</p>
        </div>
        
        <PostGrid posts={data.posts} loading={loading} currentUserId={viewerId ?? null} />
        <FeedPagination data={data} loadMore={loadMore} reload={reload} />
      </div>
    </ThreeColumnLayout>
  );
}

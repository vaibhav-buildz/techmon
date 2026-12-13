"use client";

import Image from "next/image";

import type { UserProfile } from "@/lib/types";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { CircleUserRound } from "lucide-react";
import FollowListModal from "./FollowListModal";

export default function MiniProfileCard({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [counts, setCounts] = useState({ posts: 0, followers: 0, following: 0 });
  const [loading, setLoading] = useState(true);

  // Modals state
  const [followListModalOpen, setFollowListModalOpen] = useState(false);
  const [followListType, setFollowListType] = useState<"followers" | "following">("followers");

  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const count = { count: "exact" as const, head: true };
    void Promise.all([
      supabase.from("profiles").select("id, name, headline, avatar_url, username").eq("id", userId).abortSignal(controller.signal).single(),
      supabase.from("follows").select("*", count).eq("following_id", userId).abortSignal(controller.signal),
      supabase.from("follows").select("*", count).eq("follower_id", userId).abortSignal(controller.signal),
      supabase.from("posts").select("*", count).eq("user_id", userId).eq("archived", false).abortSignal(controller.signal),
    ]).then(([profileResult, followers, following, posts]) => {
      if (controller.signal.aborted) return;
      setProfile(profileResult.data);
      setCounts({ followers: followers.count ?? 0, following: following.count ?? 0, posts: posts.count ?? 0 });
      setLoading(false);
    });
    return () => controller.abort();
  }, [userId, refreshVersion]);

  if (loading) {
    return (
      <div className="bg-surface border border-border rounded-xl p-4 animate-pulse">
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-full bg-gray-200" />
          <div className="h-4 bg-gray-200 rounded w-2/3" />
          <div className="h-3 bg-gray-200 rounded w-1/2" />
        </div>
      </div>
    );
  }

  if (!profile) return null;

  return (
    <>
      <div className="bg-surface border border-border rounded-none overflow-hidden shadow-xs">
        {/* Cover Photo Placeholder */}
        <div className="h-14 bg-accent/10 w-full relative border-b border-border" />
        
        <div className="px-4 pb-4 -mt-7 flex flex-col items-center text-center">
          <Link href={`/profile/${profile.username || userId}`} className="block relative bg-surface p-1 rounded-full hover:opacity-90 transition-opacity">
            {profile.avatar_url ? (
              <Image src={profile.avatar_url} width={56} height={56} unoptimized alt="Profile" className="w-14 h-14 rounded-full object-cover border border-border" />
            ) : (
              <div className="w-14 h-14 rounded-full bg-background border border-border flex items-center justify-center text-lg font-mono font-bold text-heading">
                {profile.name?.charAt(0)?.toUpperCase() || <CircleUserRound className="w-7 h-7" />}
              </div>
            )}
          </Link>
          
          <Link href={`/profile/${profile.username || userId}`} className="mt-2 block group">
            <h2 className="font-heading font-bold text-heading text-lg group-hover:text-accent transition-colors">{profile.name}</h2>
          </Link>
          <p className="text-xs font-mono text-muted uppercase tracking-wider mt-1 line-clamp-2">{profile.headline || "Developer"}</p>
        </div>

        <div className="border-t border-border flex justify-between text-center divide-x divide-border font-mono text-xs uppercase tracking-wider">
          <div className="flex-1 flex flex-col py-2.5">
            <span className="font-bold text-heading text-sm">{counts.posts}</span>
            <span className="text-[10px] text-muted">Posts</span>
          </div>
          <button 
            onClick={() => { setFollowListType("followers"); setFollowListModalOpen(true); }}
            className="flex-1 flex flex-col py-2.5 hover:bg-gray-50/80 transition-colors"
          >
            <span className="font-bold text-heading text-sm">{counts.followers}</span>
            <span className="text-[10px] text-muted">Followers</span>
          </button>
          <button 
            onClick={() => { setFollowListType("following"); setFollowListModalOpen(true); }}
            className="flex-1 flex flex-col py-2.5 hover:bg-gray-50/80 transition-colors"
          >
            <span className="font-bold text-heading text-sm">{counts.following}</span>
            <span className="text-[10px] text-muted">Following</span>
          </button>
        </div>
      </div>

      <FollowListModal
        isOpen={followListModalOpen}
        onClose={() => setFollowListModalOpen(false)}
        type={followListType}
        profileId={userId}
        currentUserId={userId}
        isOwner={true}
        onCountChange={() => setRefreshVersion(version => version + 1)}
      />
    </>
  );
}

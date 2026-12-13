"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import PostGrid from "@/components/PostGrid";
import FeedPagination from "@/components/FeedPagination";
import { usePostFeed } from "@/lib/usePostFeed";
import StoriesBar from "@/components/StoriesBar";
import { Users } from "lucide-react";
import ThreeColumnLayout from "@/components/ThreeColumnLayout";
import SuggestedUsers from "@/components/SuggestedUsers";

export default function Home() {
  const [userId, setUserId] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<{ name: string; avatar_url?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  
  const { data, loadMore, reload, loading: postsLoading } = usePostFeed(userId ?? undefined, true);

  useEffect(() => {
    // If password recovery link lands on root, redirect immediately to /reset-password
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    const search = typeof window !== "undefined" ? window.location.search : "";
    if (hash.includes("type=recovery") || search.includes("type=recovery")) {
      window.location.replace(new URL(`/reset-password${hash || search}`, window.location.origin));
      return;
    }

    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id || null;
      setUserId(uid);
      setLoading(false);
      
      if (uid) {
        // Fetch user profile for stories bar
        const { data: profileData } = await supabase
          .from("profiles")
          .select("name, avatar_url")
          .eq("id", uid)
          .single();
        if (profileData) {
          setUserProfile(profileData);
        }
      }
    };
    
    checkSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        const currentHash = typeof window !== "undefined" ? window.location.hash : "";
        window.location.replace(new URL(`/reset-password${currentHash}`, window.location.origin));
        return;
      }
      const uid = session?.user?.id || null;
      setUserId(uid);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen py-12 bg-background text-body">
        <div className="max-w-4xl mx-auto px-4 w-full">
          {/* Stories skeleton */}
          <div className="flex gap-4 overflow-hidden py-2 mb-6">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex flex-col items-center gap-2 shrink-0">
                <div className="w-16 h-16 rounded-full bg-gray-200 animate-pulse" />
                <div className="w-12 h-3 rounded bg-gray-200 animate-pulse" />
              </div>
            ))}
          </div>
          <div className="mb-8 space-y-3">
            <div className="h-8 bg-gray-200 rounded w-48 animate-pulse"></div>
            <div className="h-4 bg-gray-200 rounded w-64 animate-pulse"></div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-1 animate-pulse">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="aspect-square bg-gray-200"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // LOGGED IN: Following Feed
  if (userId) {
    return (
      <ThreeColumnLayout
        rightColumn={<SuggestedUsers currentUserId={userId} />}
      >
        <div className="flex flex-col gap-6 pb-20 md:pb-0">
          {/* Stories Bar */}
          {userProfile && (
            <StoriesBar userId={userId} userProfile={userProfile} />
          )}

          <div>
            <h1 className="text-2xl font-heading font-bold text-heading">Following</h1>
            <p className="text-sm text-gray-500 mt-1">Posts from people you follow.</p>
          </div>
          
          {!postsLoading && !data.error && data.posts.length === 0 ? (
            <div className="bg-surface border border-border shadow-sm rounded-xl p-12 text-center flex flex-col items-center gap-4">
              <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center border border-gray-100 mb-2">
                <Users className="w-8 h-8 text-gray-300" />
              </div>
              <h3 className="font-heading font-semibold text-xl text-heading">Welcome to your feed</h3>
              <p className="text-gray-500 font-medium">Follow people to see their posts here.</p>
              <Link 
                href="/feed"
                className="px-6 py-2.5 bg-accent text-white font-medium rounded-lg hover:bg-accent/90 transition-colors"
              >
                Explore Techmon
              </Link>
            </div>
          ) : (
            <PostGrid posts={data.posts} loading={postsLoading} currentUserId={userId} />
          )}
          <FeedPagination data={data} loadMore={loadMore} reload={reload} />
        </div>
      </ThreeColumnLayout>
    );
  }

  // LOGGED OUT: Landing Page
  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col items-center justify-center bg-background text-body px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto text-center space-y-8">
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-heading font-bold tracking-tight text-heading">
          The network for people who build.
        </h1>
        
        <p className="text-lg sm:text-xl text-body max-w-2xl mx-auto leading-relaxed">
          Connect with tech students and professionals. Share projects, code, and ideas.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4 min-h-[60px]">
          <Link
            href="/signup"
            className="px-6 py-3 bg-accent text-white font-medium rounded-lg hover:bg-accent/90 transition-colors w-full sm:w-auto"
          >
            Sign Up
          </Link>
          <Link
            href="/login"
            className="px-6 py-3 bg-surface border border-border shadow-sm text-heading font-medium rounded-lg hover:bg-gray-50 transition-colors w-full sm:w-auto"
          >
            Log In
          </Link>
        </div>
      </div>
    </div>
  );
}

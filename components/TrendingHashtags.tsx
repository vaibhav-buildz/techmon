"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Hash, TrendingUp } from "lucide-react";

export default function TrendingHashtags() {
  const [hashtags, setHashtags] = useState<{ id: string; tag: string; post_count: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    void supabase.from("trending_hashtags_view").select("id, tag, post_count").limit(5)
      .abortSignal(controller.signal).then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (error) console.error("Error fetching trending hashtags:", error);
        setHashtags(data ?? []);
        setLoading(false);
      });
    return () => controller.abort();
  }, []);

  if (loading) {
    return (
      <div className="bg-surface border border-border rounded-xl p-4 animate-pulse mt-4">
        <div className="h-4 bg-gray-200 rounded w-1/3 mb-4" />
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="flex gap-3 items-center">
              <div className="w-10 h-10 rounded-full bg-gray-200 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3 bg-gray-200 rounded w-1/2" />
                <div className="h-2 bg-gray-200 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (hashtags.length === 0) return null;

  return (
    <div className="bg-surface border border-border rounded-none p-5 shadow-xs mt-4">
      <div className="flex items-center gap-2 mb-4 pb-2 border-b border-border">
        <TrendingUp className="w-4 h-4 text-accent" />
        <h3 className="font-heading font-bold text-sm text-heading uppercase tracking-wider">Trending Topics</h3>
      </div>
      
      <div className="flex flex-col divide-y divide-border">
        {hashtags.map((tag) => (
          <Link
            key={tag.tag}
            href={`/hashtag/${tag.tag}`}
            className="flex items-center justify-between py-2.5 group hover:bg-gray-50/80 transition-colors px-1"
          >
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 bg-background border border-border flex items-center justify-center shrink-0">
                <Hash className="w-3.5 h-3.5 text-muted group-hover:text-accent transition-colors" />
              </div>
              <div className="flex flex-col">
                <span className="font-heading font-bold text-sm text-heading group-hover:text-accent transition-colors">
                  #{tag.tag}
                </span>
                <span className="text-[11px] font-mono text-muted uppercase tracking-wider">
                  {tag.post_count} post{tag.post_count === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

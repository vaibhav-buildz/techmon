"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { fetchPostPage, type FeedPage } from "@/lib/postFeed";

type FeedState = FeedPage & {
  status: "loading" | "loadingMore" | "idle";
  error: string | null;
};

const initialFeed: FeedState = { posts: [], next: null, status: "loading", error: null };

export function usePostFeed(viewerId: string | null | undefined, following = false) {
  const [feed, setFeed] = useState<{ viewerId: string | null; data: FeedState }>();
  const request = useRef({ id: 0, appending: false });
  const data = feed && feed.viewerId === viewerId ? feed.data : initialFeed;

  const load = useCallback(async (cursor: FeedPage["next"]) => {
    if (viewerId === undefined) return;
    const active = request.current;
    if (cursor && active.appending) return;

    const id = ++active.id;
    active.appending = Boolean(cursor);
    setFeed(current => ({
      viewerId,
      data: cursor && current?.viewerId === viewerId
        ? { ...current.data, status: "loadingMore", error: null }
        : initialFeed,
    }));

    try {
      const page = await fetchPostPage(viewerId, following, cursor);
      if (id !== active.id) return;
      setFeed(current => {
        const previous = cursor && current?.viewerId === viewerId ? current.data.posts : [];
        const seen = new Set(previous.map(post => post.id));
        return {
          viewerId,
          data: {
            posts: [...previous, ...page.posts.filter(post => !seen.has(post.id))],
            next: page.next,
            status: "idle",
            error: null,
          },
        };
      });
    } catch (error) {
      if (id !== active.id) return;
      console.error("Posts fetch failed:", getErrorMessage(error));
      setFeed(current => ({
        viewerId,
        data: {
          ...(current?.viewerId === viewerId ? current.data : initialFeed),
          status: "idle",
          error: cursor ? "Could not load more posts." : "Could not load posts.",
        },
      }));
    } finally {
      if (id === active.id) active.appending = false;
    }
  }, [following, viewerId]);

  const reload = useCallback(() => { void load(null); }, [load]);
  const loadMore = () => {
    if (data.next && data.status === "idle") void load(data.next);
  };

  useEffect(() => {
    const pending = request.current;
    const events = ["postCreated", "postDeleted", "postUpdated"];
    for (const event of events) window.addEventListener(event, reload);
    // Wait until setup completes so Strict Mode's first cleanup cancels its request.
    let active = true;
    queueMicrotask(() => { if (active) reload(); });
    return () => {
      active = false;
      pending.id++;
      pending.appending = false;
      for (const event of events) window.removeEventListener(event, reload);
    };
  }, [reload]);

  return { data, loadMore, reload, loading: data.status === "loading" };
}

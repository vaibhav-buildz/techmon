import { supabase } from "@/lib/supabase";
import type { Post, PostRow } from "@/lib/types";

const PAGE_SIZE = 24;

type FeedCursor = { id: string; created_at: string | null };
export type FeedPage = { posts: Post[]; next: FeedCursor | null };

export async function fetchPostPage(viewerId: string | null, following: boolean, cursor: FeedCursor | null): Promise<FeedPage> {
  let query = supabase.from("posts").select("*").eq("archived", false);
  if (following) {
    if (!viewerId) return { posts: [], next: null };
    const { data, error } = await supabase.from("follows").select("following_id").eq("follower_id", viewerId);
    if (error) throw error;
    const followingIds = data.map(row => row.following_id);
    if (!followingIds.length) return { posts: [], next: null };
    query = query.in("user_id", followingIds);
  }

  if (cursor?.created_at === null) {
    query = query.is("created_at", null).lt("id", cursor.id);
  } else if (cursor) {
    const { created_at, id } = cursor;
    query = query.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id}),created_at.is.null`);
  }

  const { data, error } = await query
    .order("created_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: false })
    .limit(PAGE_SIZE + 1);
  if (error) throw error;
  if (!data.length) return { posts: [], next: null };

  const postsData = data.slice(0, PAGE_SIZE);
  const last = postsData[postsData.length - 1];
  const next = data.length > PAGE_SIZE ? { id: last.id, created_at: last.created_at } : null;

  const postIds = postsData.map(p => p.id);
  const userIds = new Set(postsData.map(p => p.user_id));

  const sharedPostIds = postsData.filter(p => p.type === "repost" && p.shared_post_id).map(p => p.shared_post_id);
  let sharedPostsData: PostRow[] = [];
  if (sharedPostIds.length > 0) {
    const { data: spData } = await supabase.from('posts').select('*').in('id', sharedPostIds);
    if (spData) {
      sharedPostsData = spData;
      spData.forEach(p => userIds.add(p.user_id));
    }
  }

  // 2. Fetch profiles
  const { data: profilesData, error: profilesError } = await supabase
    .from("profiles")
    .select("id, name, avatar_url, headline, username")
    .in("id", Array.from(userIds));

  if (profilesError) throw profilesError;

  const profileMap = new Map(profilesData?.map(p => [p.id, p]) || []);

  // 3. Fetch likes
  let likesData: { post_id: string; user_id: string }[] = [];
  if (postIds.length > 0) {
    const { data: fetchLikesData, error: likesError } = await supabase
      .from("likes")
      .select("post_id, user_id")
      .in("post_id", postIds);

    if (likesError) {
      console.error("Error fetching likes:", likesError);
    } else {
      likesData = fetchLikesData || [];
    }
  }

  // 4. Fetch comments count
  let commentsData: { post_id: string }[] = [];
  if (postIds.length > 0) {
    const { data: fetchCommentsData, error: commentsError } = await supabase
      .from("comments")
      .select("post_id")
      .in("post_id", postIds);

    if (commentsError) {
      console.error("Error fetching comments:", commentsError);
    } else {
      commentsData = fetchCommentsData || [];
    }
  }

  // 5. Fetch if reposted by me
  let myRepostsData: { shared_post_id: string }[] = [];
  if (postIds.length > 0 && viewerId) {
    const targetPostIds = postsData.map(p => p.type === "repost" && p.shared_post_id ? p.shared_post_id : p.id);
    const { data: fetchRepostsData, error: repostsError } = await supabase
      .from("posts")
      .select("shared_post_id")
      .eq("type", "repost")
      .eq("user_id", viewerId)
      .in("shared_post_id", targetPostIds);

    if (repostsError) {
      console.error("Error fetching my reposts:", repostsError);
    } else {
      myRepostsData = fetchRepostsData || [];
    }
  }

  // 6. Fetch saved posts
  let savedPostsData: { post_id: string; collection_id: string }[] = [];
  if (postIds.length > 0 && viewerId) {
    const { data: fetchSavedData, error: savedError } = await supabase
      .from("saved_posts")
      .select("post_id, collection_id")
      .eq("user_id", viewerId)
      .in("post_id", postIds);

    if (savedError) {
      console.error("Error fetching saved posts:", savedError);
    } else {
      savedPostsData = fetchSavedData || [];
    }
  }

  // Merge
  const sharedPostMap = new Map(sharedPostsData.map(p => [p.id, p]));

  const mergedPosts = postsData.map((post) => {
    const postLikes = likesData.filter((l) => l.post_id === post.id);
    const postComments = commentsData.filter((c) => c.post_id === post.id);
    const isLikedByMe = viewerId ? postLikes.some((l) => l.user_id === viewerId) : false;

    const targetPostId = post.type === "repost" && post.shared_post_id ? post.shared_post_id : post.id;
    const isRepostedByMe = myRepostsData.some((r) => r.shared_post_id === targetPostId);

    const authorProfile = profileMap.get(post.user_id) || { name: 'Unknown', avatar_url: '', headline: '' };

    const merged: Post = {
      ...post,
      profiles: {
        name: authorProfile.name,
        avatar_url: authorProfile.avatar_url || "",
        headline: authorProfile.headline || "",
      },
      likeCount: postLikes.length,
      commentCount: postComments.length,
      isLikedByMe,
      isRepostedByMe,
      savedCollectionIds: savedPostsData.filter(s => s.post_id === post.id).map(s => s.collection_id),
    };

    if (post.type === "repost" && post.shared_post_id) {
      const original = sharedPostMap.get(post.shared_post_id);
      if (original) {
        const opProfile = profileMap.get(original.user_id) || { name: 'Unknown', avatar_url: '', headline: '' };
        merged.original_post = {
          ...original,
          profiles: {
            name: opProfile.name,
            avatar_url: opProfile.avatar_url || "",
            headline: opProfile.headline || "",
          },
          likeCount: 0,
          commentCount: 0,
          isLikedByMe: false,
        };
      }
    }

    return merged;
  });

  return { posts: mergedPosts, next };
}

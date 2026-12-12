import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error("[Cron Cleanup] Missing CRON_SECRET.");
    return Response.json({ error: "Server configuration error" }, { status: 500 });
  }

  const authorization = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${cronSecret}`);
  if (authorization.length !== expected.length || !timingSafeEqual(authorization, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("[Cron Cleanup] Missing Supabase URL or service role key.");
    return Response.json({ error: "Server configuration error" }, { status: 500 });
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const bucket = supabaseAdmin.storage.from("stories");
    const { data: jobs, error } = await supabaseAdmin.rpc("claim_story_cleanup", {
      public_url_prefix: bucket.getPublicUrl("").data.publicUrl,
    });
    if (error) {
      console.error("[Cron Cleanup] Unable to claim story cleanup.", { code: error.code });
      return Response.json({ error: "Story cleanup failed" }, { status: 500 });
    }

    let cleanedUpCount = 0;
    for (const { object_name, lease_until } of (jobs ?? []) as { object_name: string; lease_until: string }[]) {
      const { error: removalError } = await bucket.remove([object_name]);
      if (removalError) continue;

      const { error: completionError } = await supabaseAdmin.from("story_media_cleanup")
        .update({ completed_at: new Date().toISOString() })
        .eq("object_name", object_name)
        .eq("lease_until", lease_until);
      if (!completionError) cleanedUpCount += 1;
    }

    if (cleanedUpCount !== (jobs?.length ?? 0)) {
      console.error("[Cron Cleanup] Story media cleanup has outstanding work.");
      return Response.json({ error: "Story cleanup incomplete", cleanedUpCount }, { status: 503 });
    }

    return Response.json({ success: true, cleanedUpCount, timestamp: new Date().toISOString() });
  } catch {
    console.error("[Cron Cleanup] Unexpected cleanup failure.");
    return Response.json({ error: "Story cleanup failed" }, { status: 500 });
  }
}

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
    const { data: cleanedUpCount, error } = await supabaseAdmin.rpc("cleanup_expired_stories");

    if (error) {
      console.error("[Cron Cleanup] Cleanup RPC failed.", { code: error.code });
      return Response.json({ error: "Story cleanup failed" }, { status: 500 });
    }

    return Response.json({
      success: true,
      cleanedUpCount: cleanedUpCount ?? 0,
      timestamp: new Date().toISOString(),
    });
  } catch {
    console.error("[Cron Cleanup] Unexpected cleanup failure.");
    return Response.json({ error: "Story cleanup failed" }, { status: 500 });
  }
}

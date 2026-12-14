import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

type CleanupJob = { object_name: string; lease_until: string };

export async function GET(request: Request) {
  const { CRON_SECRET, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!CRON_SECRET) return Response.json({ error: "Server configuration error" }, { status: 500 });

  const authorization = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${CRON_SECRET}`);
  if (authorization.length !== expected.length || !timingSafeEqual(authorization, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return Response.json({ error: "Server configuration error" }, { status: 500 });
  }

  try {
    const admin = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin.rpc("claim_orphan_message_attachments");
    if (error) throw error;
    const jobs: CleanupJob[] = data ?? [];
    const bucket = admin.storage.from("messages");
    let cleanedUpCount = 0;
    for (const job of jobs) {
      const { error: removalError } = await bucket.remove([job.object_name]);
      if (removalError) continue;

      const { data: completed, error: completionError } = await admin.from("message_attachment_cleanup")
        .update({ completed_at: new Date().toISOString() })
        .eq("object_name", job.object_name)
        .eq("lease_until", job.lease_until)
        .is("completed_at", null)
        .select("object_name")
        .maybeSingle();
      if (!completionError && completed) cleanedUpCount += 1;
    }

    if (cleanedUpCount !== jobs.length) {
      console.error("[Message Attachment Cleanup] Outstanding leased jobs.");
      return Response.json({ error: "Message attachment cleanup incomplete", cleanedUpCount }, { status: 503 });
    }
    return Response.json({ success: true, cleanedUpCount });
  } catch {
    console.error("[Message Attachment Cleanup] Unable to complete cleanup.");
    return Response.json({ error: "Message attachment cleanup failed" }, { status: 500 });
  }
}

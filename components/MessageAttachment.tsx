"use client";

import { useEffect, useState } from "react";
import { Download, FileText, Mic } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Message } from "@/lib/types";

export function messageAttachmentPath(value: string, senderId: string): string | null {
  const publicPrefix = supabase.storage.from("messages").getPublicUrl("").data.publicUrl;
  let path = value;
  if (value.startsWith(publicPrefix)) {
    try {
      path = decodeURIComponent(value.slice(publicPrefix.length));
    } catch {
      return null;
    }
  }
  const [owner, filename, ...remaining] = path.split("/");
  return owner === senderId && filename && remaining.length === 0 && filename !== "." && filename !== ".." ? path : null;
}

export default function MessageAttachment({ message, isMine }: { message: Message; isMine: boolean }) {
  const { media_url: reference, media_type: type, sender_id: senderId, content, id } = message;
  const [signed, setSigned] = useState<{ path: string; url: string | null }>();
  const optimisticUrl = id.startsWith("temp-") && reference?.startsWith("blob:") ? reference : null;
  const path = reference ? messageAttachmentPath(reference, senderId) : null;

  useEffect(() => {
    if (!path) return;
    let active = true;

    const refresh = async () => {
      const { data } = await supabase.storage.from("messages").createSignedUrl(path, 300, {
        download: type === "document" ? content || "Document" : false,
      });
      if (active) setSigned({ path, url: data?.signedUrl ?? null });
    };

    void refresh();
    const timer = setInterval(refresh, 240_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, type, content]);

  const url = optimisticUrl ?? (signed?.path === path ? signed?.url : undefined);
  if (!url) {
    return <p className="mb-2 text-xs" role="status">{path && url === undefined ? "Loading attachment…" : "Attachment unavailable"}</p>;
  }

  if (type === "document") {
    return (
      <div className={`p-3 rounded-xl border flex items-center gap-3 mb-2 ${isMine ? "bg-white/10 border-white/20" : "bg-gray-50 border-border"}`}>
        <FileText className="w-6 h-6 shrink-0" aria-hidden="true" />
        <span className="flex-1 min-w-0 truncate text-sm">{content || "Document"}</span>
        <a href={url} download aria-label="Download document" className="p-2 rounded-full hover:opacity-70">
          <Download className="w-5 h-5" aria-hidden="true" />
        </a>
      </div>
    );
  }

  if (type === "audio") {
    return (
      <div className="mb-1 py-1">
        <div className="flex items-center gap-2 mb-1">
          <Mic className="w-4 h-4" aria-hidden="true" />
          <span className="text-xs font-mono uppercase tracking-wider">Voice Note</span>
        </div>
        <audio controls aria-label="Voice note" preload="metadata" src={url} className="w-full max-w-xs h-10 rounded" />
      </div>
    );
  }

  return (
    <div className="mb-2 -mx-1 -mt-1 overflow-hidden rounded-xl">
      {type === "video" ? (
        <video src={url} controls aria-label="Video attachment" preload="metadata" className="w-full max-h-64 object-cover" />
      ) : (
        // Signed private URLs are fetched directly by the browser.
        <img src={url} alt="Attachment" className="w-full max-h-64 object-cover" />
      )}
    </div>
  );
}

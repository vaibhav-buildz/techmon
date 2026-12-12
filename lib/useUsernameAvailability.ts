"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

type Status = "available" | "taken" | "invalid" | null;

export function useUsernameAvailability(username: string, userId?: string | null, originalUsername?: string) {
  const [result, setResult] = useState<{ username: string; userId: string | null; status: Status; message: string } | null>(null);
  const owner = userId ?? null;
  const needsLookup = username.length >= 3 && username !== originalUsername;

  useEffect(() => {
    if (!needsLookup) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      let query = supabase.from("profiles").select("id").eq("username", username).limit(1);
      if (owner) query = query.neq("id", owner);
      const { data, error } = await query.abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      const taken = Boolean(data?.length);
      setResult({
        username,
        userId: owner,
        status: error ? null : taken ? "taken" : "available",
        message: error ? "Could not check availability" : taken ? "Username is taken" : "Username is available",
      });
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [needsLookup, owner, username]);

  if (!username) return { usernameStatus: null, usernameMessage: null, checkingUsername: false };
  if (username.length < 3) {
    return { usernameStatus: "invalid", usernameMessage: "Username must be at least 3 characters", checkingUsername: false };
  }
  if (username === originalUsername) {
    return { usernameStatus: "available", usernameMessage: "This is your current username", checkingUsername: false };
  }
  const settled = result?.username === username && result.userId === owner;
  return { usernameStatus: settled ? result.status : null, usernameMessage: settled ? result.message : null, checkingUsername: !settled };
}

import { supabase } from "./supabase";

function cleanupKey(owner: string) {
  return `techmon_message_cleanup_${owner}`;
}

function readQueue(owner: string): string[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(cleanupKey(owner)) ?? "[]");
    return Array.isArray(entries) ? entries.filter((path): path is string =>
      typeof path === "string" && path.startsWith(`${owner}/`)
      && /^[\w.-]+$/.test(path.slice(owner.length + 1))
      && !path.endsWith("/.") && !path.endsWith("/..")) : [];
  } catch {
    return [];
  }
}

function writeQueue(owner: string, paths: string[]) {
  try {
    if (paths.length) localStorage.setItem(cleanupKey(owner), JSON.stringify(paths));
    else localStorage.removeItem(cleanupKey(owner));
  } catch {
    // The immediate removal still runs if browser storage is unavailable.
  }
}

export async function removeMessageFile(owner: string, path: string) {
  writeQueue(owner, [...new Set([...readQueue(owner), path])]);
  try {
    const { error } = await supabase.storage.from("messages").remove([path]);
    if (error) throw error;
    writeQueue(owner, readQueue(owner).filter(entry => entry !== path));
  } catch (error) {
    console.error("Could not remove message attachment.", error);
  }
}

export async function retryMessageFileCleanup(owner: string) {
  for (const path of readQueue(owner)) await removeMessageFile(owner, path);
}

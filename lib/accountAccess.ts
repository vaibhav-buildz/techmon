import { removeAccount } from "./accountManager";
import { supabase } from "./supabase";

export async function checkAccountAccess(userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("account_can_access");
  if (error) throw error;
  if (data === true) return true;

  removeAccount(userId);
  const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
  if (signOutError) throw signOutError;
  return false;
}

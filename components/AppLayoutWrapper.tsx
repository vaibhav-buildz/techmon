"use client";

import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js";
import { checkAccountAccess } from "@/lib/accountAccess";
import type { UserProfile } from "@/lib/types";
import { useState, useEffect, useCallback, createContext, useContext } from "react";
import { supabase } from "@/lib/supabase";
import TopNavbar from "./TopNavbar";
import TopBar from "./TopBar";
import { addAccount } from "@/lib/accountManager";
import { usePathname, useRouter } from "next/navigation";
import { logLogin, clearLoginSession } from "@/lib/logLogin";

type AppContextType = {
  user: User | null;
  profile: UserProfile | null;
  refreshProfile: (optimisticProfile?: UserProfile) => Promise<UserProfile | null>;
};

const AppContext = createContext<AppContextType>({
  user: null,
  profile: null,
  refreshProfile: async () => null,
});

export const useAppProfile = () => useContext(AppContext);

export default function AppLayoutWrapper({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const pathname = usePathname();
  const router = useRouter();

  const refreshProfile = useCallback(async (optimisticProfile?: UserProfile) => {
    if (optimisticProfile && optimisticProfile.username) {
      setProfile(optimisticProfile);
    }
    let currentUserId = user?.id;
    if (!currentUserId) {
      const { data: { session } } = await supabase.auth.getSession();
      currentUserId = session?.user?.id;
      if (!currentUserId) return null;
      setUser(session?.user ?? null);
    }

    try {
      const { data: profileData } = await supabase
        .from("profiles")
        .select("id, name, avatar_url, username, is_admin")
        .eq("id", currentUserId)
        .maybeSingle();

      if (profileData && profileData.username) {
        setProfile(profileData);
        const { data: { session } } = await supabase.auth.getSession();
        if (session) addAccount(session, profileData);
        return profileData;
      } else if (optimisticProfile && optimisticProfile.username) {
        return optimisticProfile;
      } else {
        setProfile(null);
        return null;
      }
    } catch (err) {
      console.error("[AppLayoutWrapper] Error refreshing profile:", err);
      return optimisticProfile || null;
    }
  }, [user?.id]);

  useEffect(() => {
    let revision = 0;
    let scheduled: ReturnType<typeof setTimeout> | undefined;

    const synchronize = async (event: AuthChangeEvent, session: Session | null, expectedRevision: number) => {
      try {
        if (!session || !(await checkAccountAccess(session.user.id))) {
          if (revision !== expectedRevision) return;
          if (event === "SIGNED_OUT") clearLoginSession();
          setUser(null);
          setProfile(null);
          return;
        }

        const { data, error } = await supabase.from("profiles")
          .select("id, name, avatar_url, username, is_admin").eq("id", session.user.id).maybeSingle();
        if (error) throw error;
        if (revision !== expectedRevision) return;

        setUser(session.user);
        setProfile(data?.username ? data : null);
        addAccount(session, data);
        if (event === "SIGNED_IN") void logLogin(session.user.id, session.access_token, event).catch(console.error);
      } catch (error) {
        if (revision !== expectedRevision) return;
        console.error("Error checking account session:", error);
        setUser(null);
        setProfile(null);
      } finally {
        if (revision === expectedRevision) setLoading(false);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const expectedRevision = ++revision;
      clearTimeout(scheduled);
      // Defer network and auth operations until the Supabase auth callback releases its lock.
      scheduled = setTimeout(() => void synchronize(event, session, expectedRevision), 0);
    });

    return () => {
      revision += 1;
      clearTimeout(scheduled);
      subscription.unsubscribe();
    };
  }, []);
  // Central guard: If user is authenticated but has no profile row, redirect to /onboarding
  useEffect(() => {
    if (loading) return;

    const publicAuthRoutes = [
      "/login",
      "/signup",
      "/forgot-password",
      "/reset-password",
      "/auth/callback",
      "/onboarding",
    ];

    if (user && !profile && !publicAuthRoutes.includes(pathname)) {
      router.push("/onboarding");
    }
  }, [loading, user, profile, pathname, router]);

  if (loading) {
    return <div className="min-h-screen bg-background" />;
  }

  if (!user) {
    return (
      <AppContext.Provider value={{ user, profile, refreshProfile }}>
        <div className="min-h-screen flex flex-col">
          <TopBar />
          <main className="flex-1 flex flex-col">
            {children}
          </main>
        </div>
      </AppContext.Provider>
    );
  }

  return (
    <AppContext.Provider value={{ user, profile, refreshProfile }}>
      <div className="min-h-screen flex flex-col pt-14 md:pt-16 bg-background">
        <TopNavbar user={user} profile={profile} />
        <main className="flex-1 flex flex-col pb-14 md:pb-0">
          {children}
        </main>
      </div>
    </AppContext.Provider>
  );
}

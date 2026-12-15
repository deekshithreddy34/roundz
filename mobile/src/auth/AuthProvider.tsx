import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { api, ApiError, clearMediaToken, ensureMediaToken, loadToken, saveToken, type Me } from "@/api";
import { disconnectSocket } from "@/live/socket";
import { signOutOfGoogle } from "./signIn";

type Ctx = {
  me: Me | null;
  loading: boolean;
  /** Re-reads /api/me (after saving a profile, adding photos, …). */
  refresh: () => Promise<void>;
  /** Saves a new login token (after sign-in) and loads the member. */
  signedIn: (token: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<Ctx>({
  me: null,
  loading: true,
  refresh: async () => {},
  signedIn: async () => {},
  logout: async () => {},
});

export const meKey = ["me"] as const;

/** The signed-in member, or null. A rejected token signs the app out instead of showing an error. */
export async function fetchMe(): Promise<Me | null> {
  if (!(await loadToken())) return null;
  try {
    // Photo links need the photo-only token before any photo is shown.
    await ensureMediaToken().catch(() => {});
    return await api<Me>("/me");
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      await saveToken(null);
      return null;
    }
    throw err;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isPending, refetch } = useQuery({ queryKey: meKey, queryFn: fetchMe, staleTime: 30_000 });

  const refresh = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const signedIn = useCallback(
    async (token: string) => {
      await saveToken(token);
      clearMediaToken();
      await refetch();
    },
    [refetch],
  );

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST", body: {} }).catch(() => {});
    await saveToken(null);
    clearMediaToken();
    disconnectSocket();
    await signOutOfGoogle();
    // Nothing of the last person stays behind: cached answers and photos held in memory.
    queryClient.setQueryData(meKey, null);
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" && q.queryKey[0] !== "sessions" });
    await Image.clearMemoryCache().catch(() => false);
  }, [queryClient]);

  const value = useMemo<Ctx>(
    () => ({ me: data ?? null, loading: isPending, refresh, signedIn, logout }),
    [data, isPending, refresh, signedIn, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Approved, finished profile: the people who get the Tonight / Letters / You tabs. */
export const isMember = (me: Me | null) => !!me && me.status === "APPROVED" && me.profileComplete;

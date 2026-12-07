import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

type AuthState = {
  ready: boolean;
  user: User | null;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }): ReactNode {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [state, setState] = useState<AuthState>({ ready: false, user: null });

  useEffect(() => {
    let active = true;
    let receivedAuthEvent = false;

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const shouldUpdate = event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED";
      if (!shouldUpdate) {
        return;
      }

      receivedAuthEvent = true;
      setState({ ready: true, user: session?.user ?? null });
      void router.invalidate();
      if (event !== "SIGNED_OUT") {
        void queryClient.invalidateQueries();
      }
    });

    async function loadCurrentUser(): Promise<void> {
      try {
        const { data: result } = await supabase.auth.getUser();
        if (active && !receivedAuthEvent) {
          setState({ ready: true, user: result.user });
        }
      } catch {
        if (active && !receivedAuthEvent) {
          setState({ ready: true, user: null });
        }
      }
    }

    void loadCurrentUser();

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient, router]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const state = useContext(AuthContext);
  if (state === null) {
    throw new Error("useAuth must be used inside the application shell.");
  }
  return state;
}
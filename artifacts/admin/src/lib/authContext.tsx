import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getPuter, type PuterUser } from "./puter";

export const ADMIN_USERNAMES = new Set(["GRUDACHAIN", "ScourgeXTheXOverwatcher"]);

export interface AuthState {
  user: PuterUser | null;
  isAdmin: boolean;
  isSignedIn: boolean;
  ready: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({
  user: null,
  isAdmin: false,
  isSignedIn: false,
  ready: false,
  signOut: async () => {},
});

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

interface AuthProviderProps {
  children: ReactNode;
  onSignedOut: () => void;
  triggerCheck: number;
}

export function AuthProvider({ children, onSignedOut, triggerCheck }: AuthProviderProps) {
  const [user, setUser] = useState<PuterUser | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    async function resolve() {
      try {
        const puter = getPuter();
        if (puter.auth.isSignedIn()) {
          const u = await puter.auth.getUser();
          setUser(u);
          setIsSignedIn(true);
        } else {
          setUser(null);
          setIsSignedIn(false);
        }
      } catch {
        setUser(null);
        setIsSignedIn(false);
      } finally {
        setReady(true);
      }
    }
    resolve();
  }, [triggerCheck]);

  async function signOut() {
    try {
      await getPuter().auth.signOut();
    } catch {
      // sign out regardless
    }
    setUser(null);
    setIsSignedIn(false);
    onSignedOut();
  }

  const isAdmin = !!user?.username && ADMIN_USERNAMES.has(user.username);

  return (
    <AuthContext.Provider value={{ user, isAdmin, isSignedIn, ready, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

import { useEffect, useState } from "react";
import { getPuter, type PuterUser } from "../lib/puter";

export function DashboardPage() {
  const [user, setUser] = useState<PuterUser | null>(null);

  useEffect(() => {
    getPuter()
      .auth.getUser()
      .then(setUser)
      .catch(() => null);
  }, []);

  return (
    <div className="px-6 py-10 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold text-zinc-100">Dashboard</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Welcome to the Grudge Studio admin panel.
      </p>

      {user && (
        <div className="mt-8 rounded-lg border border-zinc-800 bg-zinc-900/50 p-6">
          <div className="text-[10px] uppercase tracking-widest text-zinc-500 mb-3">
            Signed in as
          </div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-emerald-700 flex items-center justify-center text-sm font-semibold text-white">
              {user.username?.[0]?.toUpperCase() ?? "?"}
            </div>
            <div>
              <div className="text-sm font-medium text-zinc-100">
                {user.username}
              </div>
              {user.email && (
                <div className="text-xs text-zinc-400">{user.email}</div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 rounded-lg border border-zinc-800 bg-zinc-900/50 p-6">
        <div className="text-[10px] uppercase tracking-widest text-zinc-500 mb-3">
          Access
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
          <span className="text-sm text-zinc-300">Full admin access granted</span>
        </div>
        <p className="mt-3 text-xs text-zinc-500">
          Your Puter account has been verified and you have full access to this
          admin console.
        </p>
      </div>
    </div>
  );
}

import { useAuth } from "../lib/authContext";

export function DashboardPage() {
  const { user, isAdmin } = useAuth();

  return (
    <div className="px-6 py-10 max-w-3xl mx-auto">
      <h1 className="text-2xl font-semibold text-zinc-100">Dashboard</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Welcome to Grudge Studio.
      </p>

      {user && (
        <div className="mt-8 rounded-lg border border-zinc-800 bg-zinc-900/50 p-6">
          <div className="text-[10px] uppercase tracking-widest text-zinc-500 mb-3">
            Signed in as
          </div>
          <div className="flex items-center gap-3">
            <div
              className={`h-10 w-10 rounded-full flex items-center justify-center text-sm font-semibold text-white ${
                isAdmin ? "bg-emerald-700" : "bg-zinc-700"
              }`}
            >
              {user.username?.[0]?.toUpperCase() ?? "?"}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-zinc-100">
                  {user.username}
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                    isAdmin
                      ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                      : "bg-zinc-800 text-zinc-400 border border-zinc-700"
                  }`}
                >
                  {isAdmin ? "Admin" : "Member"}
                </span>
              </div>
              {user.email && (
                <div className="text-xs text-zinc-400 mt-0.5">{user.email}</div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 rounded-lg border border-zinc-800 bg-zinc-900/50 p-6">
        <div className="text-[10px] uppercase tracking-widest text-zinc-500 mb-3">
          Access level
        </div>
        {isAdmin ? (
          <>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <span className="text-sm text-zinc-300">Full admin access</span>
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              You can view and modify everything in this console.
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-zinc-500" />
              <span className="text-sm text-zinc-300">Read-only access</span>
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              You can view content in this console. Changes are restricted to
              administrators.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

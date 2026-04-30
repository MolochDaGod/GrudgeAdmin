import { useState } from "react";
import { getPuter } from "../lib/puter";

interface PuterLoginProps {
  onSignedIn: () => void;
}

export function PuterLogin({ onSignedIn }: PuterLoginProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn(): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      const puter = getPuter();
      await puter.auth.signIn();
      if (puter.auth.isSignedIn()) {
        onSignedIn();
      } else {
        setError("Sign-in was cancelled or failed. Please try again.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 bg-zinc-950">
      <div className="w-full max-w-sm rounded-xl border border-zinc-800 bg-zinc-900/60 p-8 shadow-2xl text-center">
        <div className="mb-6">
          <p className="text-xs uppercase tracking-widest text-emerald-500 mb-1">
            Admin Console
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Grudge Studio
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Sign in with your Puter account to access the admin panel.
          </p>
        </div>

        {error && (
          <p className="mb-4 text-sm text-red-400 rounded-md border border-red-900 bg-red-950/40 px-3 py-2" role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={busy}
          className="w-full rounded-md bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50 transition flex items-center justify-center gap-2"
        >
          {busy ? (
            <>
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Signing in…
            </>
          ) : (
            "Sign in with Puter"
          )}
        </button>
      </div>
    </div>
  );
}

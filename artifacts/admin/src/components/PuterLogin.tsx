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
      if (!puter.auth.isSignedIn()) {
        setError("Sign-in was cancelled or failed. Please try again.");
        return;
      }
      onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 bg-gs-bg">
      {/* Decorative top line */}
      <div className="mb-12 w-48 h-px" style={{ background: "linear-gradient(90deg,transparent,#d4af37,transparent)" }} />

      <div className="w-full max-w-sm rounded-lg border border-gs-border bg-gs-card p-8 shadow-2xl text-center"
        style={{ boxShadow: "0 0 40px rgba(0,0,0,.6), 0 0 80px rgba(212,175,55,.06)" }}>
        <img
          src={`${import.meta.env.BASE_URL}logo.png`}
          alt="Grudge Studio"
          className="mx-auto mb-4 h-20 w-20 rounded-2xl object-cover"
          style={{ boxShadow: "0 0 24px rgba(212,175,55,0.35)" }}
        />
        <p className="text-[10px] uppercase tracking-[0.3em] text-gs-gold-dim font-heading mb-2">
          Admin Console
        </p>
        <h1 className="text-2xl font-brand font-black tracking-widest mb-3"
          style={{ background: "linear-gradient(180deg,#d4af37,#f4d03f)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
          Grudge Studio
        </h1>
        <div className="my-4 w-24 h-px mx-auto" style={{ background: "linear-gradient(90deg,transparent,#d4af37,transparent)" }} />
        <p className="text-xs text-gs-dim font-body mb-6 leading-relaxed">
          Sign in with your Puter account to access the platform.
        </p>

        {error && (
          <p className="mb-4 text-xs text-gs-red rounded border border-red-900/60 bg-red-950/30 px-3 py-2" role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={busy}
          className="w-full rounded px-4 py-2.5 text-xs font-heading font-bold uppercase tracking-widest text-black disabled:opacity-50 transition-all flex items-center justify-center gap-2 hover:brightness-110"
          style={{ background: busy ? "#8b7355" : "linear-gradient(135deg,#d4af37,#8c7420)" }}
        >
          {busy ? (
            <>
              <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/40 border-t-black" />
              Signing in…
            </>
          ) : (
            "Sign in with Puter"
          )}
        </button>
      </div>

      <div className="mt-12 w-48 h-px" style={{ background: "linear-gradient(90deg,transparent,#d4af37,transparent)" }} />
    </div>
  );
}

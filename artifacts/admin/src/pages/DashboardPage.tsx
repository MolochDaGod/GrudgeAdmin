import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { adminFetch } from "../lib/adminFetch";
import { useAuth } from "../lib/authContext";

interface DashboardData {
  accounts:   { total: number };
  characters: { total: number };
  prefabs:    { total: number; byKind: Record<string, number> };
  assets:     { total: number; bySource: Record<string, number>; error?: string | null };
  d1: {
    available: boolean;
    cachedReason?: string | null;
    checkedAt: number;
    tokenSource: string | null;
    lastError: string | null;
  };
  serverTime: number;
}

function StatCard({ label, value, href, hint }: {
  label: string; value: number | string; href?: string; hint?: string;
}) {
  const inner = (
    <div className="rounded-lg border border-gs-border bg-gs-card p-4 transition hover:border-gs-gold-dim group">
      <div className="text-[9px] uppercase tracking-[0.2em] text-gs-silent font-heading mb-2">{label}</div>
      <div className="text-3xl font-heading font-bold tabular-nums text-gs-parch group-hover:text-gs-gold transition-colors">{value}</div>
      {hint && <div className="mt-1 text-[10px] text-gs-silent">{hint}</div>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function HealthDot({ ok }: { ok: boolean }) {
  return (
    <span className={`inline-block h-2 w-2 rounded-full ${ok ? "bg-gs-green shadow-[0_0_6px_#33aa55]" : "bg-gs-red"}`}
      aria-label={ok ? "ok" : "down"} />
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <h2 className="text-[10px] font-heading uppercase tracking-[0.2em] text-gs-gold-dim">{children}</h2>
      <div className="flex-1 h-px bg-gs-border" />
    </div>
  );
}

export function DashboardPage() {
  const { user, isAdmin } = useAuth();
  const q = useQuery<DashboardData>({
    queryKey: ["admin", "dashboard"],
    queryFn: () => adminFetch<DashboardData>("/admin/dashboard"),
    refetchInterval: 30_000,
    enabled: isAdmin,
  });

  return (
    <div className="h-full overflow-y-auto"><div className="mx-auto max-w-7xl px-6 py-8">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-heading font-bold tracking-widest text-gs-parch">Dashboard</h1>
          <p className="mt-1 text-xs text-gs-dim">
            Welcome back,{" "}
            <span className={isAdmin ? "text-gs-gold" : "text-gs-parch"}>{user?.username}</span>
            {" "}—{" "}
            <span className={`text-[10px] uppercase tracking-widest ${isAdmin ? "text-gs-gold" : "text-gs-dim"}`}>
              {isAdmin ? "Admin" : "Member"}
            </span>
          </p>
        </div>
        {q.dataUpdatedAt ? (
          <p className="text-[10px] text-gs-silent font-code">
            refreshed {new Date(q.dataUpdatedAt).toLocaleTimeString()}
          </p>
        ) : null}
      </div>

      {/* Non-admin notice */}
      {!isAdmin && (
        <div className="mb-6 rounded-lg border border-gs-border bg-gs-card px-5 py-4">
          <p className="text-xs text-gs-dim leading-relaxed">
            You have <span className="text-gs-parch font-medium">read-only access</span>. Stats and infrastructure details are visible to administrators only. Browse Prefabs, Assets, and Characters using the navigation.
          </p>
        </div>
      )}

      {q.isError && (
        <div className="mb-6 rounded border border-gs-red/40 bg-red-950/20 px-4 py-3 text-xs text-gs-red">
          {(q.error as Error)?.message ?? "Failed to load dashboard data."}
        </div>
      )}

      {/* Stats */}
      {isAdmin && (
        <>
          <section className="mb-8">
            <SectionTitle>Accounts & Characters</SectionTitle>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Accounts" value={q.data?.accounts.total ?? "—"} />
              <StatCard label="Characters" value={q.data?.characters.total ?? "—"} href="/grudge/characters" hint="Click to search" />
            </div>
          </section>

          <section className="mb-8">
            <SectionTitle>Grudge Nexus Assets</SectionTitle>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Prefabs" value={q.data?.prefabs.total ?? "—"} href="/grudge/prefabs" />
              <StatCard label="Cataloged (D1)" value={q.data?.assets.total ?? "—"} href="/grudge/assets" />
              <StatCard label="GCS-only" value={q.data?.assets.bySource["gcs"] ?? 0} />
              <StatCard label="Mirrored to R2" value={(q.data?.assets.bySource["r2"] ?? 0) + (q.data?.assets.bySource["both"] ?? 0)} />
            </div>

            {q.data && Object.keys(q.data.prefabs.byKind).length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-4 lg:grid-cols-7">
                {Object.entries(q.data.prefabs.byKind)
                  .sort((a, b) => b[1] - a[1])
                  .map(([kind, n]) => (
                    <div key={kind} className="rounded border border-gs-border bg-gs-surface px-3 py-2">
                      <div className="text-[9px] uppercase tracking-widest text-gs-silent font-heading">{kind}</div>
                      <div className="text-lg font-heading font-bold text-gs-parch tabular-nums">{n}</div>
                    </div>
                  ))}
              </div>
            )}
          </section>

          <section className="mb-8">
            <SectionTitle>Infrastructure</SectionTitle>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-gs-border bg-gs-card p-5">
                <div className="flex items-center gap-2 mb-3">
                  <HealthDot ok={!!q.data?.d1.available} />
                  <span className="text-sm font-heading tracking-wide text-gs-parch">Cloudflare D1 Catalog</span>
                </div>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Status</dt>
                    <dd className={q.data?.d1.available ? "text-gs-green" : "text-gs-red"}>
                      {q.data?.d1.available ? "Available" : "Down"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Token source</dt>
                    <dd className="text-gs-dim font-code">{q.data?.d1.tokenSource ?? "—"}</dd>
                  </div>
                  {q.data?.d1.lastError && (
                    <div className="mt-2 rounded bg-red-950/30 border border-gs-red/30 px-2 py-1 text-[10px] text-gs-red">
                      {q.data.d1.lastError}
                    </div>
                  )}
                </dl>
              </div>

              <div className="rounded-lg border border-gs-border bg-gs-card p-5">
                <div className="flex items-center gap-2 mb-3">
                  <HealthDot ok={!!q.data?.serverTime} />
                  <span className="text-sm font-heading tracking-wide text-gs-parch">API Server</span>
                </div>
                <div className="text-[10px] text-gs-silent font-heading uppercase tracking-widest mb-1">Server time</div>
                <div className="font-code text-xs text-gs-dim">
                  {q.data?.serverTime ? new Date(q.data.serverTime).toISOString() : "—"}
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
    </div>
  );
}

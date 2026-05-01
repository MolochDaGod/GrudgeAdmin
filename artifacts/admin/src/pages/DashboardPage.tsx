import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "wouter";
import { adminFetch } from "../lib/adminFetch";
import { useAuth } from "../lib/authContext";

// ─── shared types ───────────────────────────────────────────────────────────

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

interface AccountRow {
  id: string;
  grudgeId: string;
  displayName: string | null;
  createdAt: string;
  updatedAt: string;
  charCount: number;
}

interface AccountsPage {
  total: number;
  rows: AccountRow[];
  limit: number;
  offset: number;
}

interface GamesData {
  total: number;
  active: number;
  rows: { id: string; name: string; status: string; playerCount: number; createdAt: string }[];
  status: string;
}

interface ServersData {
  total: number;
  online: number;
  rows: { id: string; name: string; region: string; status: string; playerCapacity: number; createdAt: string }[];
  status: string;
}

interface Account {
  id: string;
  grudgeId: string;
  displayName: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Character {
  id: string;
  accountId: string;
  name: string;
  config: Record<string, unknown>;
  saveData?: unknown;
  createdAt: string;
  updatedAt: string;
  lastPlayedAt?: string | null;
}

interface Prefab {
  id: string;
  kind: string;
  name: string;
  draft: boolean;
}

// ─── shared primitives ───────────────────────────────────────────────────────

function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <h2 className="text-[10px] font-heading uppercase tracking-[0.2em] text-gs-gold-dim whitespace-nowrap">
        {children}
      </h2>
      <div className="flex-1 h-px bg-gs-border" />
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

function HealthDot({ ok, pulse }: { ok: boolean; pulse?: boolean }) {
  return (
    <span
      className={`inline-block h-2 w-2 rounded-full shrink-0 ${
        ok
          ? `bg-gs-green ${pulse ? "animate-pulse" : ""} shadow-[0_0_6px_#33aa55]`
          : "bg-gs-red"
      }`}
      aria-label={ok ? "online" : "offline"}
    />
  );
}

function StatCard({
  label, value, sub, href, accent,
}: {
  label: string; value: number | string; sub?: string; href?: string; accent?: boolean;
}) {
  const inner = (
    <div
      className={`rounded-lg border bg-gs-card p-4 transition group ${
        accent
          ? "border-gs-gold-dim/40 hover:border-gs-gold"
          : "border-gs-border hover:border-gs-gold-dim"
      }`}
    >
      <div className="text-[9px] uppercase tracking-[0.2em] text-gs-silent font-heading mb-2">{label}</div>
      <div
        className={`text-3xl font-heading font-bold tabular-nums transition-colors ${
          accent ? "text-gs-gold" : "text-gs-parch group-hover:text-gs-gold"
        }`}
      >
        {value}
      </div>
      {sub && <div className="mt-1 text-[10px] text-gs-silent">{sub}</div>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function EmptyPlaceholder({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
      <div className="text-4xl opacity-30">{icon}</div>
      <div className="text-sm font-heading tracking-wide text-gs-dim">{title}</div>
      <div className="max-w-xs text-[11px] text-gs-silent leading-relaxed">{body}</div>
    </div>
  );
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ─── ADMIN DASHBOARD ─────────────────────────────────────────────────────────

const ACCOUNTS_PAGE_SIZE = 50;
const ONLINE_THRESHOLD_MS = 15 * 60 * 1000; // 15 min

function isOnline(updatedAt: string): boolean {
  return Date.now() - new Date(updatedAt).getTime() < ONLINE_THRESHOLD_MS;
}

function AdminDashboard({ user }: { user: { username: string } | null }) {
  const [accountsOffset, setAccountsOffset] = useState(0);
  const [onlineFilter, setOnlineFilter] = useState<"all" | "online" | "offline">("all");

  const stats = useQuery<DashboardData>({
    queryKey: ["admin", "dashboard"],
    queryFn: () => adminFetch<DashboardData>("/admin/dashboard"),
    refetchInterval: 30_000,
  });

  const accounts = useQuery<AccountsPage>({
    queryKey: ["admin", "accounts", accountsOffset],
    queryFn: () =>
      adminFetch<AccountsPage>(`/admin/accounts?limit=${ACCOUNTS_PAGE_SIZE}&offset=${accountsOffset}`),
    refetchInterval: 15_000,
  });

  const games = useQuery<GamesData>({
    queryKey: ["admin", "games"],
    queryFn: () => adminFetch<GamesData>("/admin/games"),
    refetchInterval: 10_000,
  });

  const servers = useQuery<ServersData>({
    queryKey: ["admin", "servers"],
    queryFn: () => adminFetch<ServersData>("/admin/servers"),
    refetchInterval: 10_000,
  });

  const d = stats.data;
  const ac = accounts.data;
  const gm = games.data;
  const sv = servers.data;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl px-6 py-8 space-y-10">

        {/* ── Header ── */}
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[9px] uppercase tracking-[0.25em] text-gs-gold-dim font-heading mb-1">
              Platform Command
            </div>
            <h1 className="text-2xl font-heading font-bold tracking-widest text-gs-parch">
              Grudge Studio
            </h1>
            <p className="mt-1 text-xs text-gs-dim">
              Welcome,{" "}
              <span className="text-gs-gold font-heading tracking-wide">{user?.username}</span>
              {" "}·{" "}
              <span className="text-[10px] uppercase tracking-widest text-gs-gold">Administrator</span>
            </p>
          </div>
          {stats.dataUpdatedAt ? (
            <p className="text-[10px] text-gs-silent font-code mt-1">
              Refreshed {new Date(stats.dataUpdatedAt).toLocaleTimeString()}
            </p>
          ) : null}
        </div>

        {stats.isError && (
          <div className="rounded border border-gs-red/40 bg-red-950/20 px-4 py-3 text-xs text-gs-red">
            {(stats.error as Error)?.message ?? "Failed to load platform data."}
          </div>
        )}

        {/* ── Platform Stats ── */}
        <section>
          <SectionTitle>Platform Overview</SectionTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatCard
              label="Grudge IDs"
              value={d?.accounts.total ?? ac?.total ?? "—"}
              sub="registered accounts"
              accent
            />
            <StatCard
              label="Characters"
              value={d?.characters.total ?? "—"}
              sub="across all accounts"
              href="/grudge/characters"
            />
            <StatCard
              label="Prefabs"
              value={d?.prefabs.total ?? "—"}
              sub="entity definitions"
              href="/grudge/prefabs"
            />
            <StatCard
              label="Cataloged Assets"
              value={d?.assets.total ?? "—"}
              sub="in D1 catalog"
              href="/grudge/assets"
            />
            <StatCard
              label="Grudge Games"
              value={gm?.total ?? "—"}
              sub={`${gm?.active ?? 0} active`}
            />
            <StatCard
              label="Grudge Servers"
              value={sv?.total ?? "—"}
              sub={`${sv?.online ?? 0} online`}
            />
          </div>
        </section>

        {/* ── Grudge IDs ── */}
        <section>
          {/* header row */}
          <div className="flex items-center gap-3 mb-3">
            <h2 className="text-[10px] font-heading uppercase tracking-[0.2em] text-gs-gold-dim whitespace-nowrap">
              Grudge IDs
            </h2>
            <div className="flex-1 h-px bg-gs-border" />
            {/* online/offline filter pills */}
            {(() => {
              const onlineCount = ac?.rows.filter(r => isOnline(r.updatedAt)).length ?? 0;
              const offlineCount = (ac?.rows.length ?? 0) - onlineCount;
              return (
                <div className="flex items-center gap-1 shrink-0">
                  {(["all", "online", "offline"] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setOnlineFilter(f)}
                      className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[9px] font-heading uppercase tracking-widest transition-colors ${
                        onlineFilter === f
                          ? "bg-gs-gold/10 border border-gs-gold/30 text-gs-gold"
                          : "border border-gs-border text-gs-silent hover:text-gs-dim hover:border-gs-gold-dim"
                      }`}
                    >
                      {f === "online" && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_5px_#33aa55]" />}
                      {f === "offline" && <span className="h-1.5 w-1.5 rounded-full bg-gs-border" />}
                      {f === "all" ? `All · ${ac?.total ?? 0}` : f === "online" ? `Online · ${onlineCount}` : `Offline · ${offlineCount}`}
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>

          <div className="rounded-lg border border-gs-border bg-gs-card overflow-hidden">
            {/* Table header */}
            <div className="grid grid-cols-[18px_1fr_auto_auto_auto_auto] gap-x-4 px-4 py-2 border-b border-gs-border bg-gs-surface">
              {["", "Grudge ID / Display Name", "Status", "Characters", "Joined", "Last Active"].map((h) => (
                <div key={h} className="text-[9px] font-heading uppercase tracking-widest text-gs-silent">
                  {h}
                </div>
              ))}
            </div>

            {/* Rows */}
            {accounts.isLoading && (
              <div className="px-4 py-8 text-center text-xs text-gs-silent animate-pulse">
                Loading accounts…
              </div>
            )}
            {ac && ac.rows.length === 0 && (
              <EmptyPlaceholder
                icon="🪪"
                title="No Grudge IDs registered"
                body="Accounts are created when a player first logs into Grudge Nexus."
              />
            )}
            {ac?.rows
              .filter(row =>
                onlineFilter === "all" ? true :
                onlineFilter === "online" ? isOnline(row.updatedAt) :
                !isOnline(row.updatedAt)
              )
              .map((row, i) => {
                const online = isOnline(row.updatedAt);
                return (
                  <div
                    key={row.id}
                    className={`grid grid-cols-[18px_1fr_auto_auto_auto_auto] gap-x-4 px-4 py-3 text-xs items-center ${
                      i % 2 === 0 ? "" : "bg-gs-surface/40"
                    } hover:bg-gs-gold-dim/5 transition-colors`}
                  >
                    {/* status dot */}
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        online
                          ? "bg-emerald-400 shadow-[0_0_6px_#33aa55] animate-pulse"
                          : "bg-gs-border"
                      }`}
                      title={online ? "Online" : "Offline"}
                    />
                    {/* identity */}
                    <div>
                      <div className="font-heading tracking-wide text-gs-parch">{row.grudgeId}</div>
                      {row.displayName && (
                        <div className="text-[10px] text-gs-dim mt-0.5">{row.displayName}</div>
                      )}
                    </div>
                    {/* online/offline label */}
                    <div className={`font-heading uppercase tracking-widest text-[9px] text-right ${
                      online ? "text-emerald-400" : "text-gs-silent"
                    }`}>
                      {online ? "Online" : "Offline"}
                    </div>
                    <div className="text-gs-dim font-code text-right">{row.charCount}</div>
                    <div className="text-gs-silent font-code text-right whitespace-nowrap">
                      {timeAgo(row.createdAt)}
                    </div>
                    <div className="text-gs-silent font-code text-right whitespace-nowrap">
                      {timeAgo(row.updatedAt)}
                    </div>
                  </div>
                );
              })}

            {/* empty filtered state */}
            {ac && onlineFilter !== "all" && ac.rows.filter(r =>
              onlineFilter === "online" ? isOnline(r.updatedAt) : !isOnline(r.updatedAt)
            ).length === 0 && (
              <div className="px-4 py-8 text-center text-[11px] text-gs-silent">
                No {onlineFilter} players on this page.
              </div>
            )}

            {/* Pagination */}
            {ac && ac.total > ACCOUNTS_PAGE_SIZE && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-gs-border bg-gs-surface">
                <button
                  disabled={accountsOffset === 0}
                  onClick={() => setAccountsOffset(Math.max(0, accountsOffset - ACCOUNTS_PAGE_SIZE))}
                  className="text-[10px] font-heading uppercase tracking-widest text-gs-dim hover:text-gs-gold disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  ← Prev
                </button>
                <span className="text-[10px] font-code text-gs-silent">
                  {accountsOffset + 1}–{Math.min(accountsOffset + ACCOUNTS_PAGE_SIZE, ac.total)} of {ac.total}
                </span>
                <button
                  disabled={accountsOffset + ACCOUNTS_PAGE_SIZE >= ac.total}
                  onClick={() => setAccountsOffset(accountsOffset + ACCOUNTS_PAGE_SIZE)}
                  className="text-[10px] font-heading uppercase tracking-widest text-gs-dim hover:text-gs-gold disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ── Prefab Breakdown ── */}
        {d && Object.keys(d.prefabs.byKind).length > 0 && (
          <section>
            <SectionTitle>Prefabs by Kind</SectionTitle>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {Object.entries(d.prefabs.byKind)
                .sort((a, b) => b[1] - a[1])
                .map(([kind, n]) => (
                  <div key={kind} className="rounded border border-gs-border bg-gs-surface px-3 py-2.5">
                    <div className="text-[9px] uppercase tracking-widest text-gs-silent font-heading mb-1">
                      {kind}
                    </div>
                    <div className="text-xl font-heading font-bold text-gs-parch tabular-nums">{n}</div>
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* ── Grudge Games ── */}
        <section>
          <SectionTitle
            right={
              gm ? (
                <div className="flex items-center gap-1.5">
                  <HealthDot ok={gm.active > 0} pulse={gm.active > 0} />
                  <span className="text-[10px] font-code text-gs-silent">
                    {gm.active} active
                  </span>
                </div>
              ) : undefined
            }
          >
            Grudge Games
          </SectionTitle>

          <div className="rounded-lg border border-gs-border bg-gs-card overflow-hidden">
            {gm?.status === "no_table" || gm?.rows.length === 0 ? (
              <EmptyPlaceholder
                icon="🎮"
                title="No active game sessions"
                body="Grudge Game sessions will appear here in real-time once the game server infrastructure is connected."
              />
            ) : (
              <>
                <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-4 px-4 py-2 border-b border-gs-border bg-gs-surface">
                  {["Game / Session", "Players", "Status", "Started"].map((h) => (
                    <div key={h} className="text-[9px] font-heading uppercase tracking-widest text-gs-silent">{h}</div>
                  ))}
                </div>
                {gm?.rows.map((g, i) => (
                  <div
                    key={g.id}
                    className={`grid grid-cols-[1fr_auto_auto_auto] gap-x-4 px-4 py-3 text-xs items-center ${
                      i % 2 === 0 ? "" : "bg-gs-surface/40"
                    }`}
                  >
                    <div className="font-heading tracking-wide text-gs-parch">{g.name}</div>
                    <div className="text-gs-dim font-code text-right">{g.playerCount}</div>
                    <div className={`font-code text-right ${g.status === "active" ? "text-gs-green" : "text-gs-dim"}`}>
                      {g.status}
                    </div>
                    <div className="text-gs-silent font-code text-right whitespace-nowrap">{timeAgo(g.createdAt)}</div>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>

        {/* ── Grudge Servers ── */}
        <section>
          <SectionTitle
            right={
              sv ? (
                <div className="flex items-center gap-1.5">
                  <HealthDot ok={sv.online > 0} pulse={sv.online > 0} />
                  <span className="text-[10px] font-code text-gs-silent">
                    {sv.online} online
                  </span>
                </div>
              ) : undefined
            }
          >
            Grudge Servers
          </SectionTitle>

          <div className="rounded-lg border border-gs-border bg-gs-card overflow-hidden">
            {sv?.status === "no_table" || sv?.rows.length === 0 ? (
              <EmptyPlaceholder
                icon="🖥️"
                title="No servers registered"
                body="Grudge Server nodes will appear here once the server registry is connected. Each server reports its region, capacity, and health."
              />
            ) : (
              <>
                <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-4 px-4 py-2 border-b border-gs-border bg-gs-surface">
                  {["Server / Region", "Capacity", "Status", "Registered"].map((h) => (
                    <div key={h} className="text-[9px] font-heading uppercase tracking-widest text-gs-silent">{h}</div>
                  ))}
                </div>
                {sv?.rows.map((s, i) => (
                  <div
                    key={s.id}
                    className={`grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-4 px-4 py-3 text-xs items-center ${
                      i % 2 === 0 ? "" : "bg-gs-surface/40"
                    }`}
                  >
                    <div>
                      <div className="font-heading tracking-wide text-gs-parch">{s.name}</div>
                      <div className="text-[10px] text-gs-dim mt-0.5">{s.region}</div>
                    </div>
                    <div className="text-gs-dim font-code text-right">{s.playerCapacity}</div>
                    <div className={`font-code text-right ${s.status === "online" ? "text-gs-green" : "text-gs-red"}`}>
                      {s.status}
                    </div>
                    <div className="text-gs-silent font-code text-right whitespace-nowrap">{timeAgo(s.createdAt)}</div>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>

        {/* ── Infrastructure ── */}
        <section>
          <SectionTitle>Infrastructure Health</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">

            {/* D1 */}
            <div className="rounded-lg border border-gs-border bg-gs-card p-5">
              <div className="flex items-center gap-2 mb-3">
                <HealthDot ok={!!d?.d1.available} />
                <span className="text-sm font-heading tracking-wide text-gs-parch">Cloudflare D1</span>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Status</dt>
                  <dd className={d?.d1.available ? "text-gs-green" : "text-gs-red"}>
                    {d?.d1.available ? "Available" : "Down"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Token source</dt>
                  <dd className="text-gs-dim font-code">{d?.d1.tokenSource ?? "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Assets</dt>
                  <dd className="text-gs-dim font-code">{d?.assets.total ?? 0}</dd>
                </div>
                {d?.d1.lastError && (
                  <div className="mt-2 rounded bg-red-950/30 border border-gs-red/30 px-2 py-1 text-[10px] text-gs-red">
                    {d.d1.lastError}
                  </div>
                )}
              </dl>
            </div>

            {/* API Server */}
            <div className="rounded-lg border border-gs-border bg-gs-card p-5">
              <div className="flex items-center gap-2 mb-3">
                <HealthDot ok={!!d?.serverTime} />
                <span className="text-sm font-heading tracking-wide text-gs-parch">API Server</span>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Status</dt>
                  <dd className={d?.serverTime ? "text-gs-green" : "text-gs-dim"}>
                    {d?.serverTime ? "Running" : "—"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Server time</dt>
                  <dd className="font-code text-gs-dim">
                    {d?.serverTime ? new Date(d.serverTime).toISOString() : "—"}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Database */}
            <div className="rounded-lg border border-gs-border bg-gs-card p-5">
              <div className="flex items-center gap-2 mb-3">
                <HealthDot ok={!!d?.accounts} />
                <span className="text-sm font-heading tracking-wide text-gs-parch">PostgreSQL</span>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Accounts</dt>
                  <dd className="text-gs-dim font-code">{d?.accounts.total ?? "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Characters</dt>
                  <dd className="text-gs-dim font-code">{d?.characters.total ?? "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gs-silent font-heading uppercase tracking-widest text-[9px]">Prefabs</dt>
                  <dd className="text-gs-dim font-code">{d?.prefabs.total ?? "—"}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}

// ─── MEMBER DASHBOARD ────────────────────────────────────────────────────────

async function apiFetch<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

function CharacterCard({ char }: { char: Character }) {
  const hasSave = !!char.saveData;
  return (
    <div className="rounded-lg border border-gs-border bg-gs-card p-4 hover:border-gs-gold-dim transition-colors">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="font-heading tracking-wide text-gs-parch">{char.name}</div>
        <div
          className={`text-[9px] font-heading uppercase tracking-widest px-1.5 py-0.5 rounded ${
            hasSave
              ? "bg-gs-green/10 text-gs-green border border-gs-green/30"
              : "bg-gs-surface text-gs-silent border border-gs-border"
          }`}
        >
          {hasSave ? "Save" : "No save"}
        </div>
      </div>
      <div className="space-y-1 text-[10px] text-gs-silent">
        <div className="flex justify-between">
          <span className="font-heading uppercase tracking-widest">Created</span>
          <span className="font-code">{timeAgo(char.createdAt)}</span>
        </div>
        {char.lastPlayedAt && (
          <div className="flex justify-between">
            <span className="font-heading uppercase tracking-widest">Last played</span>
            <span className="font-code">{timeAgo(char.lastPlayedAt)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function MemberDashboard({ user }: { user: { username: string } | null }) {
  const grudgeId = user?.username ?? "";

  const accountQ = useQuery<Account>({
    queryKey: ["account", grudgeId],
    queryFn: () => apiFetch<Account>(`/accounts/${encodeURIComponent(grudgeId)}`),
    enabled: !!grudgeId,
    retry: false,
  });

  const charsQ = useQuery<Character[]>({
    queryKey: ["characters", accountQ.data?.id],
    queryFn: () => apiFetch<Character[]>(`/characters?accountId=${accountQ.data!.id}`),
    enabled: !!accountQ.data?.id,
  });

  const prefabsQ = useQuery<Prefab[]>({
    queryKey: ["prefabs", "public"],
    queryFn: () => apiFetch<Prefab[]>("/prefabs"),
  });

  const account = accountQ.data;
  const chars = charsQ.data ?? [];
  const prefabs = prefabsQ.data ?? [];

  const prefabsByKind = prefabs.reduce<Record<string, number>>((acc, p) => {
    acc[p.kind] = (acc[p.kind] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-6 py-8 space-y-8">

        {/* ── Header ── */}
        <div>
          <div className="text-[9px] uppercase tracking-[0.25em] text-gs-silent font-heading mb-1">
            Member Portal
          </div>
          <h1 className="text-2xl font-heading font-bold tracking-widest text-gs-parch">
            {grudgeId}
          </h1>
          <p className="mt-1 text-[10px] uppercase tracking-widest text-gs-dim font-heading">
            Read-only access
          </p>
        </div>

        {/* ── Account card ── */}
        <section>
          <SectionTitle>Your Account</SectionTitle>

          {accountQ.isLoading && (
            <div className="rounded-lg border border-gs-border bg-gs-card px-5 py-4 text-xs text-gs-silent animate-pulse">
              Looking up account…
            </div>
          )}

          {accountQ.isError && (
            <div className="rounded-lg border border-gs-border bg-gs-card px-5 py-6 text-center">
              <div className="text-2xl mb-3 opacity-40">🪪</div>
              <div className="text-sm font-heading tracking-wide text-gs-dim mb-1">
                No Grudge account found
              </div>
              <div className="text-[11px] text-gs-silent leading-relaxed max-w-xs mx-auto">
                Your Grudge ID will be created automatically the first time you sign into Grudge Nexus. Your Puter username{" "}
                <span className="font-code text-gs-parch">{grudgeId}</span> will become your Grudge ID.
              </div>
            </div>
          )}

          {account && (
            <div className="rounded-lg border border-gs-border bg-gs-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-gs-silent font-heading uppercase tracking-widest mb-0.5">Grudge ID</div>
                  <div className="text-lg font-heading font-bold tracking-wide text-gs-parch">
                    {account.grudgeId}
                  </div>
                  {account.displayName && (
                    <div className="text-xs text-gs-dim mt-0.5">{account.displayName}</div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[9px] font-heading uppercase tracking-widest text-gs-silent mb-1">Member since</div>
                  <div className="text-xs font-code text-gs-dim">
                    {new Date(account.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <div className="border-t border-gs-border pt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-[9px] font-heading uppercase tracking-widest text-gs-silent mb-0.5">Account ID</div>
                  <div className="font-code text-gs-silent truncate">{account.id}</div>
                </div>
                <div>
                  <div className="text-[9px] font-heading uppercase tracking-widest text-gs-silent mb-0.5">Last updated</div>
                  <div className="font-code text-gs-dim">{timeAgo(account.updatedAt)}</div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* ── Characters ── */}
        {(account || charsQ.isLoading) && (
          <section>
            <SectionTitle
              right={
                chars.length > 0 ? (
                  <span className="text-[10px] font-code text-gs-silent">{chars.length} character{chars.length !== 1 ? "s" : ""}</span>
                ) : undefined
              }
            >
              Your Characters
            </SectionTitle>

            {charsQ.isLoading && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="rounded-lg border border-gs-border bg-gs-card h-24 animate-pulse" />
                ))}
              </div>
            )}

            {charsQ.isSuccess && chars.length === 0 && (
              <EmptyPlaceholder
                icon="⚔️"
                title="No characters yet"
                body="Create a character when you first log into Grudge Nexus to start your journey."
              />
            )}

            {chars.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {chars.map((c) => <CharacterCard key={c.id} char={c} />)}
              </div>
            )}
          </section>
        )}

        {/* ── Platform Overview ── */}
        <section>
          <SectionTitle>Platform</SectionTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Prefabs"
              value={prefabs.length}
              sub="entity definitions"
              href="/grudge/prefabs"
            />
            {Object.entries(prefabsByKind)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([kind, n]) => (
                <StatCard key={kind} label={kind} value={n} />
              ))}
          </div>
        </section>

        {/* ── Read-only notice ── */}
        <div className="rounded-lg border border-gs-border bg-gs-surface px-5 py-4">
          <p className="text-[11px] text-gs-silent leading-relaxed">
            You have <span className="text-gs-parch">read-only</span> access to this console. Platform management, prefab editing, and asset uploads are available to administrators only.
          </p>
        </div>

      </div>
    </div>
  );
}

// ─── Entry point ─────────────────────────────────────────────────────────────

export function DashboardPage() {
  const { user, isAdmin } = useAuth();
  return isAdmin
    ? <AdminDashboard user={user} />
    : <MemberDashboard user={user} />;
}

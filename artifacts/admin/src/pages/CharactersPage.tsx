import { useState } from "react";
import { useSearchPlayers, useDeleteCharacter, getSearchPlayersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../lib/authContext";

type MatchField = "grudgeId" | "displayName" | "characterName";

const FIELD_LABEL: Record<MatchField, string> = {
  grudgeId: "grudge id",
  displayName: "username",
  characterName: "character name",
};

const inputCls = "flex-1 rounded border border-gs-border bg-gs-bg px-3 py-2 text-xs text-gs-parch outline-none focus:border-gs-gold transition-colors font-code";

export function CharactersPage() {
  const { isAdmin } = useAuth();
  const [queryInput, setQueryInput] = useState("");
  const [activeQuery, setActiveQuery] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const qc = useQueryClient();
  const searchParams = { q: activeQuery ?? "", limit: 25 };
  const search = useSearchPlayers(searchParams, {
    query: { queryKey: getSearchPlayersQueryKey(searchParams), enabled: !!activeQuery, retry: false, refetchOnWindowFocus: false },
  });

  const deleteMut = useDeleteCharacter();

  function handleSearch(): void {
    setError(null); setNotice(null);
    const q = queryInput.trim();
    if (!q) { setError("Enter a search term (grudge id, username, or character name)."); return; }
    setActiveQuery(q);
  }

  async function handleDelete(charId: string, charName: string): Promise<void> {
    if (!isAdmin) return;
    if (!window.confirm(`Delete character "${charName}"? Their save data will be lost.`)) return;
    setError(null); setNotice(null);
    try {
      await deleteMut.mutateAsync({ id: charId });
      setNotice(`Deleted ${charName} (${charId})`);
      await qc.invalidateQueries({ queryKey: getSearchPlayersQueryKey(searchParams) });
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  }

  const results = search.data?.results ?? [];
  const returnedCount = search.data?.returnedCount ?? 0;
  const hasMore = search.data?.hasMore ?? false;

  return (
    <div className="h-full overflow-y-auto"><div className="mx-auto max-w-5xl space-y-4 px-6 py-6">
      <div className="flex items-baseline justify-between mb-2">
        <h1 className="text-xl font-heading font-bold tracking-widest text-gs-parch">Characters</h1>
        {!isAdmin && <span className="text-[10px] text-gs-dim uppercase tracking-widest font-heading">Read-only view</span>}
      </div>

      <div className="rounded-lg border border-gs-border bg-gs-card p-5">
        <h2 className="text-xs font-heading uppercase tracking-widest text-gs-gold-dim mb-1">
          Player Lookup
        </h2>
        <p className="text-[10px] text-gs-silent mb-4 leading-relaxed">
          Search by <span className="text-gs-dim">grudge id</span> (e.g. <code className="font-code text-gs-parch bg-gs-muted px-1 rounded">local-Default</code>),{" "}
          <span className="text-gs-dim">username</span>, or <span className="text-gs-dim">character name</span>. Substring, case-insensitive.
        </p>
        <div className="flex gap-2">
          <label htmlFor="player-search" className="sr-only">Search players</label>
          <input id="player-search" value={queryInput} onChange={(e) => setQueryInput(e.target.value)}
            placeholder="grudge id, username, or character name"
            onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
            className={inputCls} />
          <button type="button" onClick={handleSearch}
            className="rounded px-4 py-2 text-[10px] font-heading uppercase tracking-widest text-black transition hover:brightness-110"
            style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
            Search
          </button>
        </div>

        {error && <p className="mt-3 rounded border border-gs-red/40 bg-red-950/20 px-3 py-2 text-xs text-gs-red" role="alert">{error}</p>}
        {notice && <p className="mt-3 rounded border border-gs-gold/30 bg-gs-muted px-3 py-2 text-xs text-gs-gold-dim" role="status">{notice}</p>}
      </div>

      {activeQuery && (
        <div className="space-y-3">
          {search.isLoading && <p className="text-xs text-gs-dim font-heading">Searching…</p>}
          {search.isError && (
            <p className="rounded border border-gs-red/40 bg-red-950/20 px-3 py-2 text-xs text-gs-red" role="alert">
              {(search.error as Error).message}
            </p>
          )}
          {search.data && (
            <p className="text-[10px] text-gs-silent" role="status">
              {returnedCount === 0
                ? `No matches for "${activeQuery}".`
                : hasMore
                  ? `Showing ${returnedCount} matches for "${activeQuery}" — refine your query to see more.`
                  : `${returnedCount} ${returnedCount === 1 ? "match" : "matches"} for "${activeQuery}".`}
            </p>
          )}

          {results.map((r) => (
            <div key={r.account.id} className="rounded-lg border border-gs-border bg-gs-card p-5">
              {/* Account header */}
              <div className="mb-4 flex items-start justify-between gap-3 border-b border-gs-border pb-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-heading font-bold tracking-wide text-gs-parch">
                    {r.account.displayName ?? r.account.grudgeId}
                  </h3>
                  <p className="font-code text-[10px] text-gs-dim">{r.account.grudgeId}</p>
                  <p className="mt-0.5 font-code text-[9px] text-gs-silent">{r.account.id}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="text-[10px] text-gs-dim font-heading">
                    {r.characters.length} {r.characters.length === 1 ? "character" : "characters"}
                  </span>
                  <div className="flex flex-wrap justify-end gap-1">
                    {(r.matchedFields as MatchField[]).map((f) => (
                      <span key={f} className="rounded px-1.5 py-0.5 text-[8px] uppercase tracking-widest font-heading"
                        style={{ background: "#d4af3715", color: "#d4af37", border: "1px solid #d4af3730" }}>
                        {FIELD_LABEL[f] ?? f}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Characters table */}
              {r.characters.length === 0 ? (
                <p className="text-xs text-gs-silent">No characters yet.</p>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr>
                      {["Name", "Created", "Last played", "Save", ...(isAdmin ? ["Actions"] : [])].map((h, i) => (
                        <th key={h} className={`py-2 text-[9px] font-heading uppercase tracking-widest text-gs-silent ${i === 4 ? "text-right" : "text-left"}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.characters.map((c) => (
                      <tr key={c.id} className="border-t border-gs-border/50">
                        <td className="py-2.5">
                          <div className="text-xs font-heading text-gs-parch">{c.name}</div>
                          <div className="font-code text-[9px] text-gs-silent">{c.id}</div>
                        </td>
                        <td className="py-2.5 text-[10px] text-gs-dim">{new Date(c.createdAt).toLocaleString()}</td>
                        <td className="py-2.5 text-[10px] text-gs-dim">{c.lastPlayedAt ? new Date(c.lastPlayedAt).toLocaleString() : "—"}</td>
                        <td className="py-2.5 text-[10px]">
                          <span className={c.saveData ? "text-gs-green" : "text-gs-silent"}>{c.saveData ? "yes" : "—"}</span>
                        </td>
                        {isAdmin && (
                          <td className="py-2.5 text-right">
                            <button type="button" onClick={() => handleDelete(c.id, c.name)} disabled={deleteMut.isPending}
                              className="rounded border border-gs-red/50 px-2 py-0.5 text-[10px] text-gs-red hover:bg-red-950/20 disabled:opacity-40 transition">
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
    </div>
  );
}

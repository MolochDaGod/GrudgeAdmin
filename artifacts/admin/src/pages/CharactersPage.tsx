import { useState } from "react";
import {
  useGetAccountByGrudgeId,
  useListCharacters,
  useDeleteCharacter,
  getGetAccountByGrudgeIdQueryKey,
  getListCharactersQueryKey,
} from "@workspace/api-client-react";

export function CharactersPage() {
  const [grudgeIdInput, setGrudgeIdInput] = useState("");
  const [grudgeId, setGrudgeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const accountQuery = useGetAccountByGrudgeId(grudgeId ?? "", {
    query: {
      queryKey: getGetAccountByGrudgeIdQueryKey(grudgeId ?? ""),
      enabled: !!grudgeId,
      retry: false,
      refetchOnWindowFocus: false,
    },
  });

  const accountId = accountQuery.data?.id ?? null;

  const charactersQuery = useListCharacters(
    { accountId: accountId ?? "" },
    {
      query: {
        queryKey: getListCharactersQueryKey({ accountId: accountId ?? "" }),
        enabled: !!accountId,
        refetchOnWindowFocus: false,
      },
    },
  );

  const deleteMut = useDeleteCharacter();

  function handleLookup(): void {
    setError(null);
    setNotice(null);
    const id = grudgeIdInput.trim();
    if (!id) {
      setError("Enter a grudge id (e.g. local-Default)");
      return;
    }
    setGrudgeId(id);
  }

  async function handleDelete(charId: string, charName: string): Promise<void> {
    if (
      !window.confirm(
        `Delete character "${charName}"? Their save data will be lost.`,
      )
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await deleteMut.mutateAsync({ id: charId });
      setNotice(`Deleted ${charName} (${charId})`);
      await charactersQuery.refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const accountNotFound =
    accountQuery.isError &&
    accountQuery.error instanceof Error &&
    accountQuery.error.message.includes("404");

  return (
    <div className="mx-auto max-w-5xl space-y-4 px-6 py-6">
      <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5">
        <h2 className="text-lg font-semibold text-zinc-100">
          Lookup characters by account
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Players are looked up by their grudge id (e.g.{" "}
          <code className="rounded bg-zinc-800 px-1 text-zinc-200">
            local-Default
          </code>
          ).
        </p>
        <div className="mt-3 flex gap-2">
          <input
            value={grudgeIdInput}
            onChange={(e) => setGrudgeIdInput(e.target.value)}
            placeholder="grudge id"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleLookup();
            }}
            className="flex-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            onClick={handleLookup}
            className="rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500"
          >
            Lookup
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-3 rounded border border-emerald-800 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-300">
            {notice}
          </p>
        )}
      </div>

      {grudgeId && (
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-5">
          {accountQuery.isLoading && (
            <p className="text-sm text-zinc-500">Loading account…</p>
          )}
          {accountNotFound && (
            <p className="text-sm text-amber-300">
              No account exists for grudge id{" "}
              <code className="rounded bg-zinc-800 px-1">{grudgeId}</code>.
            </p>
          )}
          {accountQuery.isError && !accountNotFound && (
            <p className="text-sm text-red-400">
              {(accountQuery.error as Error).message}
            </p>
          )}
          {accountQuery.data && (
            <>
              <div className="mb-3 flex items-baseline justify-between border-b border-zinc-800 pb-2">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-200">
                    {accountQuery.data.displayName ?? accountQuery.data.grudgeId}
                  </h3>
                  <p className="font-mono text-xs text-zinc-500">
                    {accountQuery.data.id}
                  </p>
                </div>
                <span className="text-xs text-zinc-500">
                  {charactersQuery.data?.length ?? 0} characters
                </span>
              </div>

              {charactersQuery.isLoading && (
                <p className="text-sm text-zinc-500">Loading characters…</p>
              )}
              {charactersQuery.isError && (
                <p className="text-sm text-red-400">
                  {(charactersQuery.error as Error).message}
                </p>
              )}
              {charactersQuery.data && charactersQuery.data.length === 0 && (
                <p className="text-sm text-zinc-500">No characters yet.</p>
              )}
              {charactersQuery.data && charactersQuery.data.length > 0 && (
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="py-1.5">Name</th>
                      <th className="py-1.5">Created</th>
                      <th className="py-1.5">Last played</th>
                      <th className="py-1.5">Save</th>
                      <th className="py-1.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {charactersQuery.data.map((c) => (
                      <tr
                        key={c.id}
                        className="border-t border-zinc-900 text-zinc-300"
                      >
                        <td className="py-2">
                          <div className="font-medium text-zinc-100">
                            {c.name}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-500">
                            {c.id}
                          </div>
                        </td>
                        <td className="py-2 text-xs">
                          {new Date(c.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2 text-xs">
                          {c.lastPlayedAt
                            ? new Date(c.lastPlayedAt).toLocaleString()
                            : "—"}
                        </td>
                        <td className="py-2 text-xs">
                          {c.saveData ? "yes" : "—"}
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(c.id, c.name)}
                            disabled={deleteMut.isPending}
                            className="rounded border border-red-700 px-2 py-0.5 text-xs text-red-300 hover:bg-red-900/30 disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * APIConnectionsPage — manage external AI / tool API keys.
 *
 * Lets admins register named connections (OpenAI, Anthropic, Gemini, Ollama,
 * or custom) with a base URL + API key. Keys are masked after creation and
 * stored server-side only. A test button pings the provider's /models endpoint
 * to confirm connectivity. A "Copy snippet" button emits a ready-to-use
 * fetch/curl block for use in scripts.
 */
import { useState, useEffect, useCallback } from "react";
import { adminFetch } from "../lib/adminFetch";

type Provider = "openai" | "anthropic" | "gemini" | "ollama" | "custom";

interface Connection {
  id: string;
  name: string;
  provider: Provider;
  base_url: string;
  api_key_preview: string | null;
  has_key: boolean;
  notes: string | null;
  created_at: number;
  updated_at: number;
}

interface TestResult {
  ok: boolean;
  status?: number;
  ms?: number;
  modelCount?: number | null;
  error?: string;
}

const PROVIDER_META: Record<Provider, { label: string; color: string; defaultUrl: string; icon: string }> = {
  openai:    { label: "OpenAI",    color: "text-emerald-400",  defaultUrl: "https://api.openai.com/v1",    icon: "◈" },
  anthropic: { label: "Anthropic", color: "text-orange-400",   defaultUrl: "https://api.anthropic.com",    icon: "◇" },
  gemini:    { label: "Gemini",    color: "text-blue-400",     defaultUrl: "https://generativelanguage.googleapis.com/v1beta", icon: "◆" },
  ollama:    { label: "Ollama",    color: "text-purple-400",   defaultUrl: "http://localhost:11434",        icon: "○" },
  custom:    { label: "Custom",    color: "text-gs-gold-dim",  defaultUrl: "",                             icon: "⬡" },
};

const inputCls =
  "rounded border border-gs-border bg-gs-bg px-2 py-1.5 text-xs text-gs-parch outline-none focus:border-gs-gold transition-colors placeholder:text-gs-silent w-full";
const labelCls = "text-[9px] font-heading uppercase tracking-widest text-gs-silent mb-0.5 block";

function ScriptSnippet({ conn }: { conn: Connection }) {
  const [copied, setCopied] = useState(false);
  const snippet = conn.provider === "anthropic"
    ? `curl ${conn.base_url.replace(/\/$/, "")}/v1/messages \\
  -H "x-api-key: $ANTHROPIC_API_KEY" \\
  -H "anthropic-version: 2023-06-01" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"claude-3-5-sonnet-20241022","max_tokens":1024,"messages":[{"role":"user","content":"Hello"}]}'`
    : conn.provider === "ollama"
      ? `curl ${conn.base_url.replace(/\/$/, "")}/api/generate \\
  -H "Content-Type: application/json" \\
  -d '{"model":"llama3","prompt":"Hello","stream":false}'`
      : `curl ${conn.base_url.replace(/\/$/, "")}/chat/completions \\
  -H "Authorization: Bearer $OPENAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"gpt-4o","messages":[{"role":"user","content":"Hello"}]}'`;

  return (
    <div className="mt-2 rounded border border-gs-border bg-gs-bg">
      <div className="flex items-center justify-between border-b border-gs-border px-3 py-1.5">
        <span className="text-[9px] font-heading uppercase tracking-widest text-gs-silent">curl snippet</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(snippet);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:text-gs-gold transition"
        >
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-2 text-[9px] font-code text-gs-dim leading-relaxed whitespace-pre-wrap">{snippet}</pre>
    </div>
  );
}

interface FormState {
  name: string;
  provider: Provider;
  base_url: string;
  api_key: string;
  notes: string;
}

const EMPTY_FORM: FormState = { name: "", provider: "openai", base_url: "", api_key: "", notes: "" };

export function APIConnectionsPage() {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [testResults, setTestResults] = useState<Record<string, TestResult & { pending?: boolean }>>({});
  const [expandedSnippet, setExpandedSnippet] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<{ rows: Connection[] }>("/admin/api-connections");
      setConnections(data.rows);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function openCreate() {
    setEditId(null);
    setForm({ ...EMPTY_FORM });
    setShowForm(true);
  }

  function openEdit(c: Connection) {
    setEditId(c.id);
    setForm({ name: c.name, provider: c.provider, base_url: c.base_url, api_key: "", notes: c.notes ?? "" });
    setShowForm(true);
  }

  function setProvider(p: Provider) {
    setForm((f) => ({
      ...f,
      provider: p,
      base_url: f.base_url || PROVIDER_META[p].defaultUrl,
    }));
  }

  async function handleSave() {
    if (!form.name.trim() || !form.base_url.trim()) {
      setError("Name and base URL are required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, string> = {
        name: form.name.trim(),
        provider: form.provider,
        base_url: form.base_url.trim(),
        notes: form.notes.trim(),
      };
      if (form.api_key.trim()) body.api_key = form.api_key.trim();

      if (editId) {
        await adminFetch(`/admin/api-connections/${editId}`, { method: "PUT", body: JSON.stringify(body) });
        setNotice("Connection updated.");
      } else {
        await adminFetch("/admin/api-connections", { method: "POST", body: JSON.stringify(body) });
        setNotice("Connection added.");
      }
      setShowForm(false);
      setEditId(null);
      void load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!window.confirm(`Delete connection "${name}"?`)) return;
    try {
      await adminFetch(`/admin/api-connections/${id}`, { method: "DELETE" });
      setNotice(`Deleted "${name}".`);
      void load();
    } catch (e) { setError((e as Error).message); }
  }

  async function handleTest(id: string) {
    setTestResults((r) => ({ ...r, [id]: { ok: false, pending: true } }));
    try {
      const result = await adminFetch<TestResult>(`/admin/api-connections/${id}/test`, { method: "POST", body: "{}" });
      setTestResults((r) => ({ ...r, [id]: result }));
    } catch (e) {
      setTestResults((r) => ({ ...r, [id]: { ok: false, error: (e as Error).message } }));
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-gs-bg">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gs-border bg-gs-panel px-6 py-4 shrink-0">
        <div>
          <h1 className="text-xs font-heading font-bold uppercase tracking-widest text-gs-parch">
            API Connections
          </h1>
          <p className="text-[9px] text-gs-silent mt-0.5">
            Manage AI service keys for script writing, automation, and tool integrations.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="rounded px-3 py-1.5 text-[10px] font-heading font-bold uppercase tracking-widest text-black transition hover:brightness-110"
          style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}
        >
          + Add Connection
        </button>
      </div>

      {/* Messages */}
      <div className="shrink-0 px-6">
        {error  && <p className="mt-3 rounded border border-gs-red/40 bg-red-950/20 px-3 py-2 text-[10px] text-gs-red">{error}</p>}
        {notice && <p className="mt-3 rounded border border-gs-gold/30 bg-gs-muted px-3 py-2 text-[10px] text-gs-gold-dim">{notice}</p>}
      </div>

      {/* Form */}
      {showForm && (
        <div className="mx-6 mt-4 rounded border border-gs-border bg-gs-panel p-5 shrink-0">
          <h2 className="mb-4 text-[10px] font-heading font-bold uppercase tracking-widest text-gs-parch">
            {editId ? "Edit Connection" : "New Connection"}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Name</label>
              <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="My OpenAI Key" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Provider</label>
              <select value={form.provider}
                onChange={(e) => setProvider(e.target.value as Provider)}
                className={`${inputCls} text-[10px]`}>
                {(Object.keys(PROVIDER_META) as Provider[]).map((p) => (
                  <option key={p} value={p}>{PROVIDER_META[p].label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Base URL</label>
              <input value={form.base_url} onChange={(e) => setForm((f) => ({ ...f, base_url: e.target.value }))}
                placeholder={PROVIDER_META[form.provider].defaultUrl || "https://api.example.com/v1"}
                className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>
                API Key {editId ? "(leave blank to keep existing)" : ""}
              </label>
              <input type="password" value={form.api_key}
                onChange={(e) => setForm((f) => ({ ...f, api_key: e.target.value }))}
                placeholder={editId ? "••••••••" : "sk-..."}
                className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Notes (optional)</label>
              <input value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Rate limit tier, project, etc."
                className={inputCls} />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button type="button" onClick={() => void handleSave()} disabled={saving}
              className="rounded px-4 py-1.5 text-[10px] font-heading font-bold uppercase tracking-widest text-black disabled:opacity-50 transition hover:brightness-110"
              style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
              {saving ? "Saving…" : editId ? "Update" : "Save"}
            </button>
            <button type="button" onClick={() => { setShowForm(false); setEditId(null); setError(null); }}
              className="rounded border border-gs-border px-4 py-1.5 text-[10px] font-heading uppercase tracking-widest text-gs-dim hover:text-gs-parch transition">
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Connection list */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <span className="inline-block h-5 w-5 animate-spin rounded-full border border-gs-gold border-t-transparent" />
          </div>
        )}

        {!loading && connections.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
            <div className="rounded-full border border-gs-border bg-gs-panel p-5">
              <svg className="h-8 w-8 text-gs-border" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-heading font-bold text-gs-parch">No connections yet</p>
              <p className="mt-1 text-xs text-gs-silent">Add your first AI API key to get started.</p>
            </div>
            <button type="button" onClick={openCreate}
              className="rounded px-4 py-2 text-[10px] font-heading font-bold uppercase tracking-widest text-black transition hover:brightness-110"
              style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
              Add Connection
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {connections.map((conn) => {
            const meta = PROVIDER_META[conn.provider] ?? PROVIDER_META.custom;
            const test = testResults[conn.id];
            const isExpanded = expandedSnippet === conn.id;
            return (
              <div key={conn.id} className="rounded border border-gs-border bg-gs-panel overflow-hidden">
                {/* Card header */}
                <div className="flex items-center justify-between border-b border-gs-border px-4 py-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-base shrink-0 ${meta.color}`}>{meta.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-heading font-bold text-gs-parch truncate">{conn.name}</div>
                      <div className={`text-[9px] uppercase tracking-widest ${meta.color}`}>{meta.label}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => openEdit(conn)}
                      className="rounded border border-gs-border px-2 py-0.5 text-[8px] font-heading uppercase tracking-widest text-gs-dim hover:text-gs-parch hover:border-gs-gold-dim transition">
                      Edit
                    </button>
                    <button type="button" onClick={() => void handleDelete(conn.id, conn.name)}
                      className="rounded border border-gs-border px-2 py-0.5 text-[8px] font-heading uppercase tracking-widest text-gs-red/70 hover:text-gs-red hover:border-gs-red/40 transition">
                      ✕
                    </button>
                  </div>
                </div>

                {/* Card body */}
                <div className="px-4 py-3 space-y-2">
                  <div>
                    <span className="text-[8px] font-heading uppercase tracking-widest text-gs-silent">Base URL</span>
                    <p className="text-[10px] font-code text-gs-dim truncate">{conn.base_url}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div>
                      <span className="text-[8px] font-heading uppercase tracking-widest text-gs-silent">API Key</span>
                      <p className="text-[10px] font-code text-gs-dim">
                        {conn.has_key ? (conn.api_key_preview ?? "set") : <span className="text-gs-red/60">not set</span>}
                      </p>
                    </div>
                    {conn.notes && (
                      <div className="min-w-0">
                        <span className="text-[8px] font-heading uppercase tracking-widest text-gs-silent">Notes</span>
                        <p className="text-[10px] text-gs-silent truncate">{conn.notes}</p>
                      </div>
                    )}
                  </div>

                  {/* Test result */}
                  {test && !test.pending && (
                    <div className={`rounded px-2 py-1 text-[9px] font-code ${test.ok ? "bg-emerald-950/30 text-emerald-400 border border-emerald-900/40" : "bg-red-950/20 text-gs-red border border-red-900/40"}`}>
                      {test.ok
                        ? `✓ Connected · ${test.ms}ms${test.modelCount != null ? ` · ${test.modelCount} models` : ""}`
                        : `✗ ${test.error ?? `HTTP ${test.status}`}`}
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button type="button"
                      onClick={() => void handleTest(conn.id)}
                      disabled={test?.pending}
                      className="flex items-center gap-1 rounded border border-gs-border px-2 py-1 text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch transition disabled:opacity-50">
                      {test?.pending ? (
                        <><span className="inline-block h-2.5 w-2.5 animate-spin rounded-full border border-gs-dim border-t-gs-gold" /> Testing…</>
                      ) : "⚡ Test"}
                    </button>
                    <button type="button"
                      onClick={() => setExpandedSnippet(isExpanded ? null : conn.id)}
                      className="rounded border border-gs-border px-2 py-1 text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch transition">
                      {isExpanded ? "Hide" : "{ } Snippet"}
                    </button>
                  </div>

                  {isExpanded && <ScriptSnippet conn={conn} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

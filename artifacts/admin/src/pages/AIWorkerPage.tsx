/**
 * AIWorkerPage — internal AI workspace for Grudge Nexus admins.
 *
 * Tabs:
 *   • IDE      — split-pane script editor + AI chat (OpenAI / Anthropic / Ollama / Puter)
 *   • Accounts — pick an account, auto-generate local/cloud/script options via AI
 *   • Debug    — connection health, live status, auto-detect local Ollama
 */
import { useState, useEffect, useRef, useCallback } from "react";
import { adminFetch } from "../lib/adminFetch";
import { getPuter, type PuterAIMessage } from "../lib/puter";

// ── types ─────────────────────────────────────────────────────────────────

interface APIConn {
  id: string;
  name: string;
  provider: string;
  base_url: string;
  has_key: boolean;
  api_key_preview: string | null;
}

interface ChatMsg {
  role: "user" | "assistant" | "system";
  content: string;
  pending?: boolean;
  error?: boolean;
}

interface Account {
  id: string | number;
  username: string;
  display_name?: string | null;
  role?: string | null;
}

type ProviderOpt = { id: string; label: string; type: "api" | "puter" | "local"; localUrl?: string };

interface LocalService {
  id: string;
  label: string;
  url: string;
  status: "unknown" | "ok" | "fail";
  models: string[];
}

// ── constants ──────────────────────────────────────────────────────────────

const PUTER_MODELS = [
  "claude-sonnet-4-5", "claude-3-5-haiku-20241022", "gpt-4o", "gpt-4o-mini",
  "gemini-2.0-flash", "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo",
];

const SYSTEM_PROMPT_IDE = `You are an expert game developer assistant for Grudge Nexus, an ARPG game engine.
You help write JavaScript/TypeScript scripts for the admin panel, game logic, and automation.
When generating code, use clean syntax, add brief comments, and make it immediately runnable.
The admin API is at /api with an Authorization Bearer token. Account, character, prefab, and asset endpoints exist.`;

const SYSTEM_PROMPT_ACCOUNT = `You are an AI assistant for the Grudge Nexus game engine admin.
Analyze the provided account data and generate specific, actionable options for:
1. Local AI connection suggestions (Ollama model recommendations based on their use case)
2. Puter cloud resource creation (what files/folders to create in Puter cloud)
3. Admin scripts to automate tasks for this account
Be concrete and practical. Format output as clear numbered lists.`;

// ── helpers ───────────────────────────────────────────────────────────────

function providerColor(p: string): string {
  return p === "openai" ? "text-emerald-400" : p === "anthropic" ? "text-orange-400"
    : p === "gemini" ? "text-blue-400" : p === "ollama" ? "text-purple-400"
    : p === "puter" ? "text-gs-gold" : "text-gs-dim";
}

function providerDot(p: string): string {
  return p === "openai" ? "bg-emerald-400" : p === "anthropic" ? "bg-orange-400"
    : p === "gemini" ? "bg-blue-400" : p === "ollama" ? "bg-purple-400"
    : p === "puter" ? "bg-gs-gold" : "bg-gs-dim";
}

// ── sub-components ─────────────────────────────────────────────────────────

function ChatBubble({ msg }: { msg: ChatMsg }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[82%] rounded-lg px-3 py-2 text-[11px] leading-relaxed ${
        isUser
          ? "bg-gs-gold/10 border border-gs-gold/20 text-gs-parch"
          : msg.error
            ? "bg-red-950/40 border border-gs-red/30 text-gs-red"
            : "bg-gs-panel border border-gs-border text-gs-dim"
      }`}>
        {msg.pending ? (
          <span className="flex items-center gap-1.5 text-gs-silent">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-gs-gold" />
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-gs-gold [animation-delay:150ms]" />
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-gs-gold [animation-delay:300ms]" />
          </span>
        ) : (
          <pre className="whitespace-pre-wrap font-sans">{msg.content}</pre>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// Main page
// ══════════════════════════════════════════════════════════════════════════
export function AIWorkerPage() {
  const [tab, setTab] = useState<"ide" | "accounts" | "debug">("ide");

  // connections loaded from server
  const [connections, setConnections] = useState<APIConn[]>([]);
  const [providers, setProviders] = useState<ProviderOpt[]>([]);
  const [activeProvider, setActiveProvider] = useState<ProviderOpt | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [activeModel, setActiveModel] = useState("");

  // chat
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // script editor
  const [script, setScript] = useState(`// Grudge Nexus admin script
// Connected to: /api  — use adminFetch to call endpoints

async function run() {
  const res = await fetch('/api/admin/dashboard', {
    headers: { 'Authorization': 'Bearer YOUR_TOKEN' }
  });
  const data = await res.json();
  console.log('Dashboard:', data);
}

run().catch(console.error);`);
  const [scriptOutput, setScriptOutput] = useState<string[]>([]);
  const [scriptRunning, setScriptRunning] = useState(false);

  // accounts
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [accountLoading, setAccountLoading] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<string | null>(null);
  const [suggLoading, setSuggLoading] = useState(false);

  // debug
  const [debugInfo, setDebugInfo] = useState<Record<string, unknown> | null>(null);
  const [ollamaStatus, setOllamaStatus] = useState<"unknown" | "ok" | "fail">("unknown");
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [localServices, setLocalServices] = useState<LocalService[]>([]);
  const [testResults, setTestResults] = useState<Record<string, {ok: boolean; ms?: number; error?: string}>>({}); 

  // ── load connections ────────────────────────────────────────────────────
  useEffect(() => {
    void adminFetch<{ rows: APIConn[] }>("/admin/api-connections")
      .then(d => setConnections(d.rows))
      .catch(() => {});
  }, []);

  // ── auto-detect local services on mount ─────────────────────────────────
  useEffect(() => {
    const PROBES: { id: string; label: string; url: string; tagsPath: string; parseModels: (d: unknown) => string[] }[] = [
      {
        id: "ollama",
        label: "Ollama",
        url: "http://localhost:11434",
        tagsPath: "/api/tags",
        parseModels: (d) => ((d as { models?: { name: string }[] }).models ?? []).map(m => m.name),
      },
      {
        id: "lmstudio",
        label: "LM Studio",
        url: "http://localhost:1234",
        tagsPath: "/v1/models",
        parseModels: (d) => ((d as { data?: { id: string }[] }).data ?? []).map(m => m.id),
      },
      {
        id: "jan",
        label: "Jan.ai",
        url: "http://localhost:1337",
        tagsPath: "/v1/models",
        parseModels: (d) => ((d as { data?: { id: string }[] }).data ?? []).map(m => m.id),
      },
    ];
    void (async () => {
      const results = await Promise.all(
        PROBES.map(async (p) => {
          try {
            const r = await fetch(`${p.url}${p.tagsPath}`, { signal: AbortSignal.timeout(2500) });
            if (!r.ok) return { ...p, status: "fail" as const, models: [] };
            const models = p.parseModels(await r.json());
            return { ...p, status: "ok" as const, models };
          } catch {
            return { ...p, status: "fail" as const, models: [] };
          }
        }),
      );
      setLocalServices(results);
      // backfill legacy ollama state for debug display
      const ollama = results.find(s => s.id === "ollama");
      if (ollama) {
        setOllamaStatus(ollama.status);
        setOllamaModels(ollama.models);
      }
    })();
  }, []);

  // ── rebuild provider list whenever connections or local services change ──
  useEffect(() => {
    const live = localServices.filter(s => s.status === "ok");
    const opts: ProviderOpt[] = [
      { id: "puter", label: "Puter AI", type: "puter" },
      ...live.map(s => ({ id: `local-${s.id}`, label: s.label, type: "local" as const, localUrl: s.url })),
      ...connections.map(c => ({ id: c.id, label: c.name, type: "api" as const })),
    ];
    setProviders(opts);
    setActiveProvider(prev => prev ?? (opts.length > 0 ? opts[0] : null));
  }, [connections, localServices]);

  // ── load models when provider changes ──────────────────────────────────
  useEffect(() => {
    if (!activeProvider) return;
    setModels([]);
    setActiveModel("");
    if (activeProvider.type === "puter") {
      setModels(PUTER_MODELS);
      setActiveModel(PUTER_MODELS[0]);
      return;
    }
    if (activeProvider.type === "local") {
      const svc = localServices.find(s => `local-${s.id}` === activeProvider.id);
      if (svc?.models.length) {
        setModels(svc.models);
        setActiveModel(svc.models[0]);
      }
      return;
    }
    void adminFetch<{ models: string[] }>(`/admin/ai-worker/models/${activeProvider.id}`)
      .then(d => {
        setModels(d.models);
        if (d.models.length > 0) setActiveModel(d.models[0]);
      })
      .catch(() => {});
  }, [activeProvider, localServices]);

  // ── scroll chat on new messages ────────────────────────────────────────
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ── load accounts ──────────────────────────────────────────────────────
  useEffect(() => {
    if (tab !== "accounts") return;
    setAccountLoading(true);
    void adminFetch<{ accounts: Account[] }>("/admin/accounts?limit=50")
      .then(d => setAccounts(d.accounts ?? []))
      .catch(() => {})
      .finally(() => setAccountLoading(false));
  }, [tab]);

  // ── load debug info ────────────────────────────────────────────────────
  useEffect(() => {
    if (tab !== "debug") return;
    void adminFetch<Record<string, unknown>>("/admin/ai-worker/debug")
      .then(d => setDebugInfo(d))
      .catch(() => {});
  }, [tab]);

  // ── send AI message ────────────────────────────────────────────────────
  const sendMessage = useCallback(async (extraUserMsg?: string) => {
    if (!activeProvider) return;
    const text = (extraUserMsg ?? chatInput).trim();
    if (!text) return;
    setChatInput("");
    const userMsg: ChatMsg = { role: "user", content: text };
    const history = [...messages, userMsg];
    setMessages([...history, { role: "assistant", content: "", pending: true }]);
    setChatBusy(true);

    try {
      let content = "";
      const sysPrompt = tab === "accounts" ? SYSTEM_PROMPT_ACCOUNT : SYSTEM_PROMPT_IDE;

      if (activeProvider.type === "puter") {
        const puter = getPuter();
        const puterMsgs: PuterAIMessage[] = [
          { role: "system", content: sysPrompt },
          ...history.filter(m => m.role !== "system").map(m => ({
            role: m.role as "user" | "assistant",
            content: m.content,
          })),
        ];
        const result = await puter.ai.chat(puterMsgs, { model: activeModel || undefined });
        content = typeof result === "string"
          ? result
          : (result as { message?: { content?: string } })?.message?.content ?? "";
      } else if (activeProvider.type === "local") {
        const localUrl = activeProvider.localUrl ?? "";
        const isOllama = activeProvider.id === "local-ollama";
        if (isOllama) {
          const r = await fetch(`${localUrl}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: activeModel || "llama3.2",
              stream: false,
              messages: [
                { role: "system", content: sysPrompt },
                ...history.filter(m => m.role !== "system").map(m => ({ role: m.role, content: m.content })),
              ],
            }),
            signal: AbortSignal.timeout(60_000),
          });
          const d = await r.json() as { message?: { content?: string } };
          content = d.message?.content ?? "";
        } else {
          // OpenAI-compatible local API (LM Studio, Jan.ai, etc.)
          const r = await fetch(`${localUrl}/v1/chat/completions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: activeModel || undefined,
              messages: [
                { role: "system", content: sysPrompt },
                ...history.filter(m => m.role !== "system").map(m => ({ role: m.role, content: m.content })),
              ],
            }),
            signal: AbortSignal.timeout(60_000),
          });
          const d = await r.json() as { choices?: { message?: { content?: string } }[] };
          content = d.choices?.[0]?.message?.content ?? "";
        }
      } else {
        const res = await adminFetch<{ content: string }>("/admin/ai-worker/chat", {
          method: "POST",
          body: JSON.stringify({
            connection_id: activeProvider.id,
            model: activeModel || undefined,
            messages: history.map(m => ({ role: m.role, content: m.content })),
            context: sysPrompt,
          }),
        });
        content = res.content;
      }

      setMessages(prev => [
        ...prev.filter(m => !m.pending),
        { role: "assistant", content },
      ]);
    } catch (e) {
      setMessages(prev => [
        ...prev.filter(m => !m.pending),
        { role: "assistant", content: (e as Error).message, error: true },
      ]);
    } finally {
      setChatBusy(false);
    }
  }, [activeProvider, activeModel, chatInput, messages, tab]);

  // ── run script (sandboxed eval) ────────────────────────────────────────
  const runScript = useCallback(() => {
    setScriptRunning(true);
    setScriptOutput([]);
    const logs: string[] = [];
    const origLog = console.log;
    const origErr = console.error;
    const origWarn = console.warn;
    const capture = (...args: unknown[]) => {
      logs.push(args.map(a => typeof a === "object" ? JSON.stringify(a, null, 2) : String(a)).join(" "));
      setScriptOutput([...logs]);
    };
    console.log = capture;
    console.error = (...a) => capture("[ERR]", ...a);
    console.warn = (...a) => capture("[WARN]", ...a);
    try {
      // eslint-disable-next-line no-new-func
      const fn = new Function("fetch", "console", script);
      const result = fn(fetch, { log: capture, error: (...a: unknown[]) => capture("[ERR]", ...a), warn: (...a: unknown[]) => capture("[WARN]", ...a) });
      if (result instanceof Promise) {
        result
          .then(() => { setScriptOutput([...logs, "[done]"]); })
          .catch(e => { setScriptOutput([...logs, `[error] ${(e as Error).message}`]); })
          .finally(() => setScriptRunning(false));
        return;
      }
    } catch (e) {
      setScriptOutput([`[error] ${(e as Error).message}`]);
    } finally {
      console.log = origLog;
      console.error = origErr;
      console.warn = origWarn;
      setScriptRunning(false);
    }
  }, [script]);

  // ── ask AI about current script ────────────────────────────────────────
  const askAboutScript = useCallback(() => {
    const prompt = `Review or improve this script:\n\`\`\`js\n${script}\n\`\`\`\nDescribe what it does and suggest improvements or fix any issues.`;
    void sendMessage(prompt);
    setTab("ide");
  }, [script, sendMessage]);

  // ── generate account options ────────────────────────────────────────────
  const generateForAccount = useCallback(async () => {
    if (!selectedAccount || !activeProvider) return;
    setSuggLoading(true);
    setAiSuggestions(null);
    const prompt = `Account data:
- Username: ${selectedAccount.username}
- Display name: ${selectedAccount.display_name ?? "none"}
- Role: ${selectedAccount.role ?? "player"}
- ID: ${selectedAccount.id}

Generate:
1. Top 3 recommended Ollama models for this user's likely game dev needs
2. 2 Puter cloud folders/files to create for this user (e.g. scripts/, saves/)
3. 1 ready-to-run admin script to automate something useful for this account`;
    const userMsg: ChatMsg = { role: "user", content: prompt };
    const hist = [userMsg];
    try {
      if (activeProvider.type === "puter") {
        const puter = getPuter();
        const result = await puter.ai.chat(
          [{ role: "system", content: SYSTEM_PROMPT_ACCOUNT }, { role: "user", content: prompt }],
          { model: activeModel || undefined },
        );
        setAiSuggestions(typeof result === "string" ? result : (result as {message?: {content?: string}})?.message?.content ?? "");
      } else if (activeProvider.type === "local") {
        const localUrl = activeProvider.localUrl ?? "";
        const isOllama = activeProvider.id === "local-ollama";
        const r = isOllama
          ? await fetch(`${localUrl}/api/chat`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ model: activeModel, stream: false, messages: [{ role: "user", content: prompt }] }),
              signal: AbortSignal.timeout(60_000),
            })
          : await fetch(`${localUrl}/v1/chat/completions`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ model: activeModel, messages: [{ role: "user", content: prompt }] }),
              signal: AbortSignal.timeout(60_000),
            });
        const d = await r.json() as { message?: { content?: string }; choices?: { message?: { content?: string } }[] };
        setAiSuggestions(d.message?.content ?? d.choices?.[0]?.message?.content ?? "");
      } else {
        const res = await adminFetch<{ content: string }>("/admin/ai-worker/chat", {
          method: "POST",
          body: JSON.stringify({
            connection_id: activeProvider.id,
            model: activeModel || undefined,
            messages: hist.map(m => ({ role: m.role, content: m.content })),
            context: SYSTEM_PROMPT_ACCOUNT,
          }),
        });
        setAiSuggestions(res.content);
      }
    } catch (e) {
      setAiSuggestions(`Error: ${(e as Error).message}`);
    } finally {
      setSuggLoading(false);
    }
  }, [selectedAccount, activeProvider, activeModel]);

  // ── create Puter cloud folder for account ─────────────────────────────
  const createPuterFolder = useCallback(async () => {
    if (!selectedAccount) return;
    try {
      const puter = getPuter();
      const base = `grudge-nexus/${selectedAccount.username}`;
      await puter.fs.mkdir(base, { recursive: true });
      await puter.fs.mkdir(`${base}/scripts`, { recursive: true });
      await puter.fs.mkdir(`${base}/exports`, { recursive: true });
      await puter.fs.write(`${base}/README.txt`,
        `Grudge Nexus workspace for ${selectedAccount.username}\nCreated: ${new Date().toISOString()}`,
        { overwrite: true },
      );
      alert(`✓ Puter cloud created: ${base}/`);
    } catch (e) {
      alert(`Puter error: ${(e as Error).message}`);
    }
  }, [selectedAccount]);

  // ── test a connection ──────────────────────────────────────────────────
  const testConnection = useCallback(async (id: string) => {
    setTestResults(r => ({ ...r, [id]: { ok: false } }));
    try {
      const res = await adminFetch<{ ok: boolean; ms?: number; error?: string }>(
        `/admin/api-connections/${id}/test`,
        { method: "POST", body: "{}" },
      );
      setTestResults(r => ({ ...r, [id]: res }));
    } catch (e) {
      setTestResults(r => ({ ...r, [id]: { ok: false, error: (e as Error).message } }));
    }
  }, []);

  // ── shared: provider bar ───────────────────────────────────────────────
  const ProviderBar = () => (
    <div className="flex items-center gap-3 border-b border-gs-border bg-gs-panel px-4 py-2.5 shrink-0 overflow-x-auto">
      <span className="text-[9px] font-heading uppercase tracking-widest text-gs-silent shrink-0">Provider</span>
      <div className="flex items-center gap-1.5 flex-wrap">
        {providers.map(p => (
          <button key={p.id} type="button"
            onClick={() => setActiveProvider(p)}
            className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[9px] font-heading uppercase tracking-widest transition ${
              activeProvider?.id === p.id
                ? "border-gs-gold/50 bg-gs-muted text-gs-gold"
                : "border-gs-border text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch"
            }`}>
            <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${
              p.type === "puter" ? "bg-gs-gold" :
              p.type === "local" ? "bg-purple-400" :
              connections.find(c => c.id === p.id)?.provider === "openai" ? "bg-emerald-400" :
              connections.find(c => c.id === p.id)?.provider === "anthropic" ? "bg-orange-400" :
              connections.find(c => c.id === p.id)?.provider === "ollama" ? "bg-purple-400" : "bg-gs-dim"
            }`} />
            {p.label}
          </button>
        ))}
        {providers.length === 0 && (
          <span className="text-[9px] text-gs-red">No providers — add one in API Connections</span>
        )}
      </div>
      {models.length > 0 && (
        <>
          <span className="ml-auto text-[9px] font-heading uppercase tracking-widest text-gs-silent shrink-0">Model</span>
          <select value={activeModel} onChange={e => setActiveModel(e.target.value)}
            className="rounded border border-gs-border bg-gs-bg px-2 py-1 text-[10px] font-code text-gs-parch outline-none focus:border-gs-gold transition max-w-[180px] shrink-0">
            {models.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </>
      )}
    </div>
  );

  // ── tab: IDE ──────────────────────────────────────────────────────────
  const IDETab = () => (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* Script editor pane */}
      <div className="flex w-[55%] min-w-0 flex-col border-r border-gs-border">
        <div className="flex items-center justify-between border-b border-gs-border bg-gs-panel px-3 py-2 shrink-0">
          <span className="text-[9px] font-heading uppercase tracking-widest text-gs-gold">Script Editor</span>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={askAboutScript} disabled={chatBusy}
              className="rounded border border-gs-border px-2 py-1 text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch transition disabled:opacity-40">
              Ask AI ↗
            </button>
            <button type="button"
              onClick={() => void sendMessage(`Write me a new Grudge Nexus admin script that: `)}
              disabled={chatBusy}
              className="rounded border border-gs-border px-2 py-1 text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch transition disabled:opacity-40">
              Generate
            </button>
            <button type="button" onClick={runScript} disabled={scriptRunning}
              className="rounded px-2 py-1 text-[9px] font-heading uppercase tracking-widest text-black disabled:opacity-40 transition hover:brightness-110"
              style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
              {scriptRunning ? "Running…" : "▶ Run"}
            </button>
            <button type="button" onClick={() => { setScript(""); setScriptOutput([]); }}
              className="rounded border border-gs-border px-2 py-1 text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:border-gs-red/40 hover:text-gs-red transition">
              Clear
            </button>
          </div>
        </div>

        <textarea
          value={script}
          onChange={e => setScript(e.target.value)}
          spellCheck={false}
          className="flex-1 resize-none bg-[#0b0b14] p-4 font-code text-[11px] text-[#c9d1d9] outline-none leading-relaxed overflow-y-auto min-h-0"
          style={{ tabSize: 2, caretColor: "#d4af37" }}
          placeholder="// Write your script here..."
          onKeyDown={e => {
            if (e.key === "Tab") {
              e.preventDefault();
              const s = e.currentTarget;
              const start = s.selectionStart;
              const end = s.selectionEnd;
              const v = s.value;
              const next = v.substring(0, start) + "  " + v.substring(end);
              setScript(next);
              requestAnimationFrame(() => { s.selectionStart = s.selectionEnd = start + 2; });
            }
          }}
        />

        {/* Output console */}
        <div className="border-t border-gs-border bg-[#080810] shrink-0" style={{ maxHeight: "140px" }}>
          <div className="flex items-center justify-between border-b border-gs-border/50 px-3 py-1">
            <span className="text-[8px] font-heading uppercase tracking-widest text-gs-silent">Output</span>
            {scriptOutput.length > 0 && (
              <button type="button" onClick={() => setScriptOutput([])}
                className="text-[8px] font-heading text-gs-silent hover:text-gs-dim transition">Clear</button>
            )}
          </div>
          <div className="overflow-y-auto px-3 py-1.5" style={{ maxHeight: "110px" }}>
            {scriptOutput.length === 0 ? (
              <span className="text-[10px] text-gs-silent italic">No output yet — press Run to execute.</span>
            ) : scriptOutput.map((line, i) => (
              <div key={i} className={`font-code text-[10px] leading-relaxed ${line.startsWith("[error]") ? "text-gs-red" : line.startsWith("[WARN]") ? "text-amber-400" : "text-[#79c0ff]"}`}>
                {line}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* AI chat pane */}
      <div className="flex flex-1 min-w-0 flex-col">
        <div className="flex items-center justify-between border-b border-gs-border bg-gs-panel px-3 py-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-heading uppercase tracking-widest text-gs-gold">AI Chat</span>
            {activeProvider && (
              <span className={`text-[8px] font-heading uppercase tracking-widest ${
                activeProvider.type === "puter" ? "text-gs-gold" : providerColor(
                  connections.find(c => c.id === activeProvider.id)?.provider ?? ""
                )
              }`}>
                {activeProvider.label}{activeModel ? ` · ${activeModel.split("/").pop()}` : ""}
              </span>
            )}
          </div>
          <button type="button" onClick={() => setMessages([])}
            className="text-[9px] font-heading uppercase tracking-widest text-gs-silent hover:text-gs-dim transition">
            Clear
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 flex flex-col gap-2">
          {messages.length === 0 && (
            <div className="flex h-full items-center justify-center">
              <div className="text-center space-y-3">
                <div className="text-2xl opacity-20">⬡</div>
                <p className="text-[10px] text-gs-silent">Start chatting or ask about your script.</p>
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {[
                    "Write a script to list all prefabs",
                    "How do I query the D1 database?",
                    "Generate an asset migration script",
                    "What API endpoints are available?",
                  ].map(s => (
                    <button key={s} type="button" onClick={() => void sendMessage(s)}
                      className="rounded border border-gs-border px-2 py-1 text-[9px] text-gs-silent hover:border-gs-gold-dim hover:text-gs-parch transition">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          {messages.map((m, i) => <ChatBubble key={i} msg={m} />)}
          {/* When AI replies with code, offer to insert into editor */}
          {messages.length > 0 && messages[messages.length - 1].role === "assistant" && !messages[messages.length - 1].pending && (
            (() => {
              const last = messages[messages.length - 1].content;
              const codeMatch = last.match(/```(?:js|javascript|typescript|ts)?\n([\s\S]*?)```/);
              if (!codeMatch) return null;
              const code = codeMatch[1];
              return (
                <div className="flex justify-start">
                  <button type="button"
                    onClick={() => setScript(code)}
                    className="mt-1 rounded border border-gs-gold/30 bg-gs-muted px-2 py-1 text-[9px] font-heading uppercase tracking-widest text-gs-gold-dim hover:border-gs-gold/60 hover:text-gs-gold transition">
                    ↙ Insert into Editor
                  </button>
                </div>
              );
            })()
          )}
          <div ref={chatEndRef} />
        </div>

        <div className="border-t border-gs-border bg-gs-panel px-3 py-2.5 shrink-0">
          <div className="flex gap-2">
            <textarea
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              rows={2}
              placeholder={activeProvider ? `Message ${activeProvider.label}…` : "Select a provider above"}
              className="flex-1 resize-none rounded border border-gs-border bg-gs-bg px-2 py-1.5 text-[11px] text-gs-parch outline-none focus:border-gs-gold transition placeholder:text-gs-silent"
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (!chatBusy) void sendMessage();
                }
              }}
            />
            <button type="button" onClick={() => void sendMessage()} disabled={chatBusy || !chatInput.trim() || !activeProvider}
              className="rounded px-3 py-1.5 text-[9px] font-heading font-bold uppercase tracking-widest text-black disabled:opacity-40 transition hover:brightness-110 self-end"
              style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
              Send
            </button>
          </div>
          <p className="mt-1 text-[8px] text-gs-silent">Enter to send · Shift+Enter for newline · AI-detected code blocks can be inserted into editor</p>
        </div>
      </div>
    </div>
  );

  // ── tab: Accounts ─────────────────────────────────────────────────────
  const AccountsTab = () => (
    <div className="flex h-full min-h-0 overflow-hidden">
      {/* Account list */}
      <div className="w-64 shrink-0 border-r border-gs-border flex flex-col">
        <div className="border-b border-gs-border bg-gs-panel px-3 py-2 shrink-0">
          <span className="text-[9px] font-heading uppercase tracking-widest text-gs-gold">Accounts</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          {accountLoading && (
            <div className="flex items-center justify-center py-8">
              <span className="h-4 w-4 animate-spin rounded-full border border-gs-gold border-t-transparent" />
            </div>
          )}
          {accounts.map(a => (
            <button key={a.id} type="button"
              onClick={() => { setSelectedAccount(a); setAiSuggestions(null); }}
              className={`w-full border-b border-gs-border/50 px-3 py-2.5 text-left transition hover:bg-gs-muted ${
                selectedAccount?.id === a.id ? "bg-gs-muted border-l-2 border-l-gs-gold" : ""
              }`}>
              <div className="text-[10px] font-heading font-bold text-gs-parch truncate">{a.username}</div>
              {a.display_name && <div className="text-[8px] text-gs-silent truncate">{a.display_name}</div>}
              {a.role && <div className="text-[8px] text-gs-gold-dim">{a.role}</div>}
            </button>
          ))}
          {!accountLoading && accounts.length === 0 && (
            <p className="px-3 py-4 text-[10px] text-gs-silent">No accounts found.</p>
          )}
        </div>
      </div>

      {/* Account AI panel */}
      <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
        {!selectedAccount ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-xs text-gs-silent">Select an account to generate AI options.</p>
          </div>
        ) : (
          <>
            {/* Account header */}
            <div className="border-b border-gs-border bg-gs-panel px-5 py-3 shrink-0">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-heading font-bold text-gs-parch">{selectedAccount.username}</div>
                  <div className="text-[9px] text-gs-silent">{selectedAccount.display_name ?? ""} · ID {selectedAccount.id}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => void createPuterFolder()}
                    className="rounded border border-gs-border px-2.5 py-1.5 text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch transition">
                    ☁ Puter Folder
                  </button>
                  <button type="button" onClick={() => void generateForAccount()} disabled={suggLoading || !activeProvider}
                    className="rounded px-3 py-1.5 text-[9px] font-heading font-bold uppercase tracking-widest text-black disabled:opacity-40 transition hover:brightness-110"
                    style={{ background: "linear-gradient(135deg,#d4af37,#8c7420)" }}>
                    {suggLoading ? "Generating…" : "⚡ Generate Options"}
                  </button>
                </div>
              </div>
            </div>

            {/* Generated suggestions */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
              {suggLoading && (
                <div className="flex flex-col items-center gap-3 py-12">
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-gs-gold border-t-transparent" />
                  <p className="text-[10px] text-gs-silent">Generating options for {selectedAccount.username}…</p>
                </div>
              )}
              {aiSuggestions && !suggLoading && (
                <div className="space-y-4">
                  <div className="rounded border border-gs-border bg-gs-panel">
                    <div className="flex items-center justify-between border-b border-gs-border px-4 py-2">
                      <span className="text-[9px] font-heading uppercase tracking-widest text-gs-gold">
                        AI-Generated Options
                      </span>
                      <div className="flex gap-2">
                        <button type="button"
                          onClick={() => {
                            setMessages([{ role: "user", content: `Further refine these suggestions for ${selectedAccount.username}:\n\n${aiSuggestions}` }]);
                            void sendMessage(`Further refine these suggestions for ${selectedAccount.username}:\n\n${aiSuggestions}`);
                            setTab("ide");
                          }}
                          className="text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:text-gs-parch transition">
                          Refine in Chat ↗
                        </button>
                        <button type="button"
                          onClick={() => {
                            const codeMatch = aiSuggestions.match(/```(?:js|javascript|typescript|ts)?\n([\s\S]*?)```/);
                            if (codeMatch) { setScript(codeMatch[1]); setTab("ide"); }
                          }}
                          className="text-[9px] font-heading uppercase tracking-widest text-gs-dim hover:text-gs-gold transition">
                          Extract Script ↗
                        </button>
                      </div>
                    </div>
                    <div className="px-4 py-3">
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-gs-dim leading-relaxed">{aiSuggestions}</pre>
                    </div>
                  </div>
                </div>
              )}
              {!aiSuggestions && !suggLoading && (
                <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 text-center">
                  <p className="text-xs text-gs-dim">Click <strong className="text-gs-parch">Generate Options</strong> to get AI-powered recommendations for this account.</p>
                  <ul className="text-[10px] text-gs-silent space-y-1 text-left">
                    <li>• Local Ollama model suggestions</li>
                    <li>• Puter cloud structure to create</li>
                    <li>• Ready-to-run admin scripts</li>
                  </ul>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  // ── tab: Debug ────────────────────────────────────────────────────────
  const DebugTab = () => (
    <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
      {/* Server status */}
      <section>
        <h2 className="mb-3 text-[9px] font-heading uppercase tracking-widest text-gs-gold">Server Status</h2>
        {debugInfo ? (
          <div className="rounded border border-gs-border bg-gs-panel divide-y divide-gs-border">
            {[
              ["D1 Database", debugInfo.d1 ? "✓ Available" : "✗ Unavailable", debugInfo.d1 ? "text-emerald-400" : "text-gs-red"],
              ["Server Time", new Date((debugInfo.serverTime as number) ?? 0).toLocaleString(), "text-gs-dim"],
              ["Node.js", String(debugInfo.nodeVersion ?? ""), "text-gs-dim"],
              ["Connections", String((debugInfo.connections as unknown[])?.length ?? 0), "text-gs-dim"],
            ].map(([k, v, cls]) => (
              <div key={k} className="flex items-center justify-between px-4 py-2.5">
                <span className="text-[10px] text-gs-dim">{k}</span>
                <span className={`text-[10px] font-code ${cls}`}>{v}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2 py-3">
            <span className="h-3 w-3 animate-spin rounded-full border border-gs-gold border-t-transparent" />
            <span className="text-[10px] text-gs-silent">Loading…</span>
          </div>
        )}
      </section>

      {/* API Connections health */}
      <section>
        <h2 className="mb-3 text-[9px] font-heading uppercase tracking-widest text-gs-gold">API Connection Health</h2>
        {connections.length === 0 ? (
          <p className="text-[10px] text-gs-silent">No connections configured.</p>
        ) : (
          <div className="rounded border border-gs-border bg-gs-panel divide-y divide-gs-border">
            {connections.map(c => {
              const r = testResults[c.id];
              return (
                <div key={c.id} className="flex items-center justify-between px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${
                      r ? (r.ok ? "bg-emerald-400" : "bg-gs-red") : "bg-gs-border"
                    }`} />
                    <span className="text-[10px] text-gs-parch">{c.name}</span>
                    <span className={`text-[8px] uppercase tracking-widest ${providerColor(c.provider)}`}>{c.provider}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {r && (
                      <span className={`text-[9px] font-code ${r.ok ? "text-emerald-400" : "text-gs-red"}`}>
                        {r.ok ? `${r.ms}ms` : (r.error ?? "fail").slice(0, 30)}
                      </span>
                    )}
                    <button type="button" onClick={() => void testConnection(c.id)}
                      className="rounded border border-gs-border px-2 py-0.5 text-[8px] font-heading uppercase tracking-widest text-gs-dim hover:border-gs-gold-dim hover:text-gs-parch transition">
                      Test
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Local Services — auto-detected on load */}
      <section>
        <h2 className="mb-3 text-[9px] font-heading uppercase tracking-widest text-gs-gold">Local Services</h2>
        <div className="rounded border border-gs-border bg-gs-panel divide-y divide-gs-border">
          {localServices.length === 0 ? (
            <div className="flex items-center gap-2 px-4 py-3">
              <span className="h-3 w-3 animate-spin rounded-full border border-gs-gold border-t-transparent shrink-0" />
              <span className="text-[10px] text-gs-silent">Scanning…</span>
            </div>
          ) : localServices.map(svc => (
            <div key={svc.id} className="px-4 py-3">
              <div className="flex items-center gap-3">
                <span className={`h-2 w-2 rounded-full shrink-0 ${
                  svc.status === "ok" ? "bg-emerald-400" : "bg-gs-border"
                }`} />
                <span className="text-[10px] font-medium text-gs-parch">{svc.label}</span>
                <span className="text-[9px] font-code text-gs-silent">{svc.url}</span>
                {svc.status === "ok" && (
                  <span className="ml-auto text-[9px] text-emerald-400">{svc.models.length} model{svc.models.length !== 1 ? "s" : ""} — ready</span>
                )}
                {svc.status === "fail" && (
                  <span className="ml-auto text-[9px] text-gs-silent">not running</span>
                )}
              </div>
              {svc.status === "ok" && svc.models.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {svc.models.slice(0, 6).map(m => (
                    <span key={m} className="rounded border border-purple-900/40 bg-purple-950/20 px-1.5 py-0.5 text-[8px] font-code text-purple-300">{m}</span>
                  ))}
                  {svc.models.length > 6 && <span className="text-[8px] text-gs-silent px-1 py-0.5">+{svc.models.length - 6} more</span>}
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="mt-1.5 text-[9px] text-gs-silent">
          Detected services appear automatically as providers above. Supported: Ollama, LM Studio, Jan.ai.
        </p>
      </section>

      {/* Puter status */}
      <section>
        <h2 className="mb-3 text-[9px] font-heading uppercase tracking-widest text-gs-gold">Puter Cloud</h2>
        <div className="rounded border border-gs-border bg-gs-panel px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full bg-gs-gold" />
            <span className="text-[10px] text-gs-dim">Puter AI available via SDK (client-side)</span>
          </div>
          <p className="mt-1.5 text-[9px] text-gs-silent">
            Puter AI runs in-browser — no API key needed. Select "Puter AI" as provider to use it.
            Models: {PUTER_MODELS.slice(0, 3).join(", ")}, and more.
          </p>
        </div>
      </section>
    </div>
  );

  // ── render ─────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full flex-col overflow-hidden bg-gs-bg">
      {/* Page header */}
      <div className="flex items-center justify-between border-b border-gs-border bg-gs-panel px-6 py-3 shrink-0">
        <div>
          <h1 className="text-xs font-heading font-bold uppercase tracking-widest text-gs-parch">AI Worker</h1>
          <p className="text-[9px] text-gs-silent mt-0.5">Internal AI workspace — script IDE, account generator, connection debug.</p>
        </div>
        <div className="flex items-center gap-1 rounded border border-gs-border bg-gs-bg p-0.5">
          {(["ide", "accounts", "debug"] as const).map(t => (
            <button key={t} type="button" onClick={() => setTab(t)}
              className={`rounded px-3 py-1 text-[9px] font-heading uppercase tracking-widest transition ${
                tab === t ? "bg-gs-muted text-gs-gold" : "text-gs-dim hover:text-gs-parch"
              }`}>
              {t === "ide" ? "AI IDE" : t === "accounts" ? "Accounts" : "Debug"}
            </button>
          ))}
        </div>
      </div>

      <ProviderBar />

      {/* Tab content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {tab === "ide" && <IDETab />}
        {tab === "accounts" && <AccountsTab />}
        {tab === "debug" && <DebugTab />}
      </div>
    </div>
  );
}

import { useState } from "react";
import { adminCreateChallenge, adminListChallenges, adminPatchChallenge, adminPublishDaily } from "../api";
import type { AdminChallenge } from "../api";
import type { ModeId } from "../engine/types";

const MODES: ModeId[] = ["orbit", "origin", "scale", "majority"];
const STATUSES = ["draft", "validated", "published", "archived"] as const;
const TOKEN_KEY = "meridian-admin-token";

export default function Admin() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? "");
  const [items, setItems] = useState<AdminChallenge[] | null>(null);
  const [error, setError] = useState("");
  const [sel, setSel] = useState<string | null>(null); // challenge id, or "new"
  const [game, setGame] = useState<ModeId>("orbit");
  const [newId, setNewId] = useState("");
  const [status, setStatus] = useState<string>("published");
  const [payload, setPayload] = useState("");
  const [answerKey, setAnswerKey] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notice, setNotice] = useState("");

  const load = async (tok: string) => {
    setError(""); setNotice("");
    try {
      const list = await adminListChallenges(tok);
      sessionStorage.setItem(TOKEN_KEY, tok);
      setItems(list);
    } catch {
      setItems(null);
      setError("Could not load challenges - check the admin token (and that ADMIN_TOKEN is set on the API).");
    }
  };

  const open = (ch: AdminChallenge) => {
    setSel(ch.id); setGame(ch.game); setStatus(ch.status ?? "published");
    setPayload(JSON.stringify(ch.payload, null, 2));
    setAnswerKey(JSON.stringify(ch.answer_key ?? {}, null, 2));
    setError(""); setNotice("");
  };

  const openNew = () => {
    setSel("new"); setNewId(""); setStatus("draft");
    setPayload(JSON.stringify({ id: "", mode: game }, null, 2));
    setAnswerKey("{}");
    setError(""); setNotice("");
  };

  const save = async () => {
    setError(""); setNotice("");
    let pay: unknown, key: unknown;
    try { pay = JSON.parse(payload); key = JSON.parse(answerKey); }
    catch { setError("Payload and answer key must be valid JSON."); return; }
    try {
      if (sel === "new") {
        if (!newId.trim()) { setError("A new challenge needs an id."); return; }
        pay = { ...(pay as object), id: newId.trim() };
        await adminCreateChallenge(token, { id: newId.trim(), game, payload: pay as Record<string, unknown>, answer_key: key as Record<string, unknown> });
        setNotice(`Created ${newId.trim()} (published by default on the API - patch its status if it should start as draft).`);
      } else if (sel) {
        await adminPatchChallenge(token, sel, { status, payload: pay, answer_key: key });
        setNotice(`Saved ${sel}.`);
      }
      await load(token);
    } catch { setError("Save failed - see the API response in devtools or check the token."); }
  };

  const publish = async () => {
    setError(""); setNotice("");
    try { await adminPublishDaily(token, date); setNotice(`Daily sets published for ${date}.`); }
    catch { setError(`Publish failed for ${date} - every mode needs enough published challenges.`); }
  };

  if (!items) return (
    <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-10 sm:px-6" data-testid="admin-screen">
      <h1 className="text-3xl font-semibold tracking-tight">Admin</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">Challenge list, editing and daily publishing. Requires the API&apos;s <code>ADMIN_TOKEN</code>.</p>
      <form className="mt-6 flex gap-2" onSubmit={(e) => { e.preventDefault(); void load(token); }}>
        <input className="input" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Admin token" data-testid="admin-token" aria-label="Admin token" autoComplete="off" />
        <button className="btn-primary" disabled={!token} data-testid="admin-connect">Connect</button>
      </form>
      {error && <p className="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
    </main>
  );

  const current = items.find((i) => i.id === sel);
  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6" data-testid="admin-screen">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Admin</h1>
        <span className="text-sm text-[var(--muted)]">{items.length} challenges</span>
        <button className="btn-ghost ml-auto" onClick={openNew} data-testid="admin-new">New challenge</button>
      </div>
      {error && <p className="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
      {notice && <p className="mt-4 text-sm text-emerald-600 dark:text-emerald-400" role="status">{notice}</p>}

      <div className="mt-6 grid gap-4 lg:grid-cols-5">
        <section className="card p-4 lg:col-span-2" aria-label="Challenges">
          {MODES.map((m) => (
            <div key={m} className="mb-4 last:mb-0">
              <h2 className="text-xs font-bold tracking-[0.2em] text-[var(--muted)]">{m.toUpperCase()}</h2>
              <ul className="mt-2 space-y-1">
                {items.filter((i) => i.game === m).map((ch) => (
                  <li key={ch.id}>
                    <button className={`w-full rounded-lg px-3 py-2 text-left text-sm ${sel === ch.id ? "bg-[var(--panel)] font-semibold" : "hover:bg-[var(--panel)]"}`} onClick={() => open(ch)} data-testid={`admin-item-${ch.id}`}>
                      <span className="block truncate">{String(ch.payload.question ?? ch.payload.subject ?? ch.payload.prompt ?? ch.payload.name ?? ch.id)}</span>
                      <span className="text-xs text-[var(--muted)]">{ch.id} · {ch.status ?? "published"}</span>
                    </button>
                  </li>
                ))}
                {!items.some((i) => i.game === m) && <li className="px-3 py-1 text-sm text-[var(--muted)]">None</li>}
              </ul>
            </div>
          ))}
        </section>

        <section className="card p-5 lg:col-span-3" aria-label="Editor">
          {sel === null && <p className="text-sm text-[var(--muted)]">Pick a challenge on the left, or create a new one.</p>}
          {sel !== null && (
            <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip accent-orbit">{sel === "new" ? "NEW" : sel}</span>
                {current && <span className="text-sm text-[var(--muted)]">game: {current.game}</span>}
              </div>
              {sel === "new" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <input className="input" value={newId} onChange={(e) => setNewId(e.target.value)} placeholder="id e.g. orbit-cairo" data-testid="admin-new-id" aria-label="New challenge id" />
                  <select className="input" value={game} onChange={(e) => setGame(e.target.value as ModeId)} data-testid="admin-new-game" aria-label="Game">
                    {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              )}
              {sel !== "new" && (
                <label className="block text-sm">Status
                  <select className="input mt-1" value={status} onChange={(e) => setStatus(e.target.value)} data-testid="admin-status" aria-label="Status">
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
              )}
              <label className="block text-sm">Payload (public - shown to players)
                <textarea className="input mt-1 min-h-36 w-full font-mono text-xs" value={payload} onChange={(e) => setPayload(e.target.value)} data-testid="admin-payload" aria-label="Payload JSON" spellCheck={false} />
              </label>
              <label className="block text-sm">Answer key (secret - revealed after scoring)
                <textarea className="input mt-1 min-h-28 w-full font-mono text-xs" value={answerKey} onChange={(e) => setAnswerKey(e.target.value)} data-testid="admin-answer-key" aria-label="Answer key JSON" spellCheck={false} />
              </label>
              <button className="btn-primary" data-testid="admin-save">Save challenge</button>
            </form>
          )}

          <div className="mt-8 border-t border-[var(--line)] pt-5">
            <h2 className="font-semibold">Publish daily sets</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">Regenerates each mode&apos;s set for the date from published challenges (same picker as extended auto-publish on the server).</p>
            <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void publish(); }}>
              <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="admin-publish-date" aria-label="Date to publish" />
              <button className="btn-ghost" data-testid="admin-publish">Publish daily</button>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}

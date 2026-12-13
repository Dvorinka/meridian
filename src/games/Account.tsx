import { useState } from "react";
import { loginAccount, logoutAccount, mergeGuest, registerAccount } from "../api";
import type { ApiProfile } from "../api";

interface Props { profile: ApiProfile | null; onAuthChange: () => void }

export default function Account({ profile, onAuthChange }: Props) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loggedIn = Boolean(profile?.email && !profile.email.startsWith("guest:"));

  const auth = async (mode: "register" | "login") => {
    setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "register") await registerAccount(email.trim(), password, name.trim());
      else await loginAccount(email.trim(), password);
      // Fold any guest-token history into the account before refreshing identity.
      const m = await mergeGuest().catch(() => ({ merged: false }));
      onAuthChange();
      setNotice(m.merged ? "Welcome! Your guest progress was merged into your account." : (mode === "register" ? "Account created - you are signed in." : "Signed in."));
      setPassword("");
    } catch {
      setError(mode === "register" ? "Could not register - the email may already be taken, or the password is under 8 characters." : "Invalid email or password.");
    }
    setBusy(false);
  };

  const logout = async () => {
    setBusy(true); setError(""); setNotice("");
    try { await logoutAccount(); } catch { /* cookie cleared server-side best-effort */ }
    onAuthChange();
    setBusy(false);
    setNotice("Signed out. You are back to guest play on this device.");
  };

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-10 sm:px-6" data-testid="account-screen">
      <h1 className="text-3xl font-semibold tracking-tight">Account</h1>
      {loggedIn ? (
        <>
          <p className="mt-2 text-[var(--muted)]">Signed in as <strong>{profile!.name || profile!.email}</strong> ({profile!.email})</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="card p-4"><p className="text-xs tracking-[0.2em] text-[var(--muted)]">XP</p><p className="mt-1 text-2xl font-bold">{profile!.xp}</p></div>
            <div className="card p-4"><p className="text-xs tracking-[0.2em] text-[var(--muted)]">STREAK</p><p className="mt-1 text-2xl font-bold">{profile!.streak}d</p></div>
            <div className="card p-4"><p className="text-xs tracking-[0.2em] text-[var(--muted)]">BEST ORBIT</p><p className="mt-1 text-2xl font-bold">{(profile!.best.orbit ?? 0).toLocaleString()}</p></div>
          </div>
          <p className="mt-4 text-sm text-[var(--muted)]">Daily scores, XP and streaks now sync to this account on every device.</p>
          <button className="btn-ghost mt-6" disabled={busy} onClick={() => void logout()} data-testid="account-logout">Sign out</button>
        </>
      ) : (
        <>
          <p className="mt-2 text-[var(--muted)]">No account needed to play - accounts sync your XP, streaks and best scores across devices. Registering merges any guest progress on this device.</p>
          <form className="card mt-6 space-y-3 p-5" onSubmit={(e) => { e.preventDefault(); void auth("register"); }}>
            <h2 className="font-semibold">Create account</h2>
            <input className="input w-full" value={name} onChange={(e) => setName(e.target.value)} placeholder="Display name" data-testid="account-name" aria-label="Display name" autoComplete="name" />
            <input className="input w-full" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" data-testid="account-email" aria-label="Email" autoComplete="email" />
            <input className="input w-full" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (8+ characters)" data-testid="account-password" aria-label="Password" autoComplete="new-password" />
            <button className="btn-primary" disabled={busy || !email || password.length < 8} data-testid="account-register">{busy ? "Working…" : "Register"}</button>
          </form>
          <form className="card mt-4 space-y-3 p-5" onSubmit={(e) => { e.preventDefault(); void auth("login"); }}>
            <h2 className="font-semibold">Sign in</h2>
            <input className="input w-full" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" data-testid="account-login-email" aria-label="Email" autoComplete="email" />
            <input className="input w-full" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" data-testid="account-login-password" aria-label="Password" autoComplete="current-password" />
            <button className="btn-ghost" disabled={busy || !email || !password} data-testid="account-login">{busy ? "Working…" : "Sign in"}</button>
          </form>
        </>
      )}
      {notice && <p className="mt-4 text-sm text-emerald-600 dark:text-emerald-400" role="status">{notice}</p>}
      {error && <p className="mt-4 text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>}
    </main>
  );
}

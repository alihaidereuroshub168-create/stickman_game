import { useState } from "react";
import { useApp } from "../state/store";

export default function AuthCard() {
  const {
    user,
    authLoading,
    isSupabaseConfigured,
    teamCode,
    setTeamCode,
    signIn,
    signUp,
    signOut,
  } = useApp();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [teamInput, setTeamInput] = useState(teamCode);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  if (!isSupabaseConfigured) {
    return (
      <section className="card">
        <h2>
          🔐 Account & Cloud Sync <span className="badge demo">Guest mode</span>
        </h2>
        <p className="sub">
          Backend configure nahi hai — app fully playable hai guest mode mein. Coins/streak is browser mein
          save hote hain. Supabase add karne ke baad login + leaderboard + team sync enable hoga.
        </p>
      </section>
    );
  }

  if (authLoading) {
    return (
      <section className="card">
        <h2>🔐 Account & Cloud Sync</h2>
        <p className="note">Loading account...</p>
      </section>
    );
  }

  if (user) {
    return (
      <section className="card">
        <h2>
          🔐 Account & Cloud Sync <span className="badge">Live</span>
        </h2>
        <p className="sub">
          Logged in: <b>{user.email}</b>. Coins, streak, breaks cloud mein sync honge.
        </p>
        <div className="row" style={{ marginTop: 8, gap: 8, flexWrap: "wrap" }}>
          <input
            type="text"
            placeholder="Team code (optional)"
            value={teamInput}
            onChange={(e) => setTeamInput(e.target.value)}
            style={{ flex: 1, minWidth: 140 }}
          />
          <button
            className="ghost"
            onClick={() => {
              void setTeamCode(teamInput).then(() => setMsg("Team code save ho gaya."));
            }}
          >
            Team set karo
          </button>
        </div>
        {teamCode && (
          <p className="note">
            Current team: <b>{teamCode}</b> — leaderboard is team filter hoga.
          </p>
        )}
        {msg && <p className="note">{msg}</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button
            className="ghost"
            onClick={() => {
              void signOut();
            }}
          >
            Logout
          </button>
        </div>
      </section>
    );
  }

  const submit = async () => {
    setBusy(true);
    setMsg("");
    const fn = mode === "login" ? signIn : signUp;
    const err = await fn(email.trim(), password);
    setBusy(false);
    if (err) setMsg(err);
    else setMsg(mode === "login" ? "Login ho gaya!" : "Signup ho gaya — email confirm karo agar zaruri ho.");
  };

  return (
    <section className="card">
      <h2>🔐 Account & Cloud Sync</h2>
      <p className="sub">
        Email/password se login karo — guest mode bhi fully playable hai, login optional hai.
      </p>
      <div className="row" style={{ gap: 8, marginBottom: 8 }}>
        <button
          className={mode === "login" ? "primary" : "ghost"}
          onClick={() => setMode("login")}
        >
          Login
        </button>
        <button
          className={mode === "signup" ? "primary" : "ghost"}
          onClick={() => setMode("signup")}
        >
          Signup
        </button>
      </div>
      <input
        type="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        style={{ width: "100%", marginBottom: 6 }}
      />
      <input
        type="password"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        style={{ width: "100%", marginBottom: 8 }}
      />
      <button className="primary" disabled={busy} onClick={() => void submit()}>
        {busy ? "..." : mode === "login" ? "Login karo" : "Signup karo"}
      </button>
      {msg && <p className="note">{msg}</p>}
    </section>
  );
}
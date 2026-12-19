import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useApp } from "../state/store";

type Row = { id: string; display_name: string | null; breaks_today: number; streak: number };

export default function LeaderboardCard() {
  const { breaksToday, streak, user, teamCode, leaderboardRefreshKey, isSupabaseConfigured } = useApp();
  const [rows, setRows] = useState<Row[]>([]);
  const [isDemo, setIsDemo] = useState(true);
  const [teamWeekBreaks, setTeamWeekBreaks] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!supabase || !user) {
        setRows([]);
        setIsDemo(true);
        setTeamWeekBreaks(null);
        return;
      }
      setLoading(true);
      try {
        let q = supabase
          .from("profiles")
          .select("id, display_name, breaks_today, streak, team_code")
          .order("breaks_today", { ascending: false })
          .order("streak", { ascending: false })
          .limit(10);
        if (teamCode) q = q.eq("team_code", teamCode);
        const { data, error } = await q;
        if (cancelled) return;
        if (error || !data || data.length === 0) {
          setRows([]);
          setIsDemo(true);
        } else {
          setRows(
            data
              .map((r) => ({
                id: r.id,
                display_name: r.display_name,
                breaks_today: r.breaks_today ?? 0,
                streak: r.streak ?? 0,
              }))
              .sort((a, b) => b.breaks_today - a.breaks_today || b.streak - a.streak),
          );
          setIsDemo(false);
        }

        if (teamCode) {
          const { data: rpcData } = await supabase.rpc("team_breaks_this_week", {
            p_team_code: teamCode,
          });
          if (!cancelled && typeof rpcData === "number") setTeamWeekBreaks(rpcData);
        } else {
          setTeamWeekBreaks(null);
        }
      } catch {
        if (!cancelled) {
          setRows([]);
          setIsDemo(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user, teamCode, leaderboardRefreshKey, isSupabaseConfigured]);

  const demoRows = [
    { name: "Ali", breaks: 4, streak: 9 },
    { name: "Hamza (tum)", breaks: breaksToday, streak },
    { name: "Sara", breaks: 3, streak: 6 },
    { name: "Usman", breaks: 2, streak: 3 },
  ].sort((a, b) => b.breaks - a.breaks || b.streak - a.streak);

  return (
    <section className="card">
      <h2>
        👥 Team Leaderboard{" "}
        <span className={"badge " + (isDemo ? "demo" : "")}>
          {isDemo ? "Demo data" : "Live"}
        </span>
      </h2>
      <p className="sub">
        Team lead ko sirf ye dikhega: kis ne breaks liye, streak kya hai.{" "}
        <b>Koi screenshot nahi, koi video nahi — wellness without surveillance.</b>
      </p>
      {loading && <p className="note">Loading leaderboard...</p>}
      <table>
        <tbody>
          <tr>
            <th>#</th>
            <th>Member</th>
            <th>Breaks aaj</th>
            <th>Streak</th>
          </tr>
          {isDemo
            ? demoRows.map((r, i) => (
                <tr key={r.name} className={r.name.startsWith("Hamza") ? "me" : ""}>
                  <td>{i + 1}</td>
                  <td>{r.name}</td>
                  <td id={r.name.startsWith("Hamza") ? "myBreaks" : undefined}>{r.breaks}</td>
                  <td id={r.name.startsWith("Hamza") ? "myStreak" : undefined}>
                    🔥 {r.streak} din
                  </td>
                </tr>
              ))
            : rows.map((r, i) => {
                const isMe = user && r.id === user.id;
                return (
                  <tr key={r.id} className={isMe ? "me" : ""}>
                    <td>{i + 1}</td>
                    <td>{r.display_name || (isMe ? "Tum" : "Player")}</td>
                    <td id={isMe ? "myBreaks" : undefined}>{r.breaks_today}</td>
                    <td id={isMe ? "myStreak" : undefined}>🔥 {r.streak} din</td>
                  </tr>
                );
              })}
        </tbody>
      </table>
      {isDemo && !user && (
        <p className="note">
          Login karne par real leaderboard yahan aayega. Abhi demo data dikh raha hai.
        </p>
      )}
      <p className="note">
        🏆 Friday Team Challenge: poori team ke 20 breaks = sab ko bonus coins. Akele bore nahi, team ke
        sath maza.
        {teamCode && teamWeekBreaks !== null && (
          <>
            {" "}Team <b>{teamCode}</b>: is hafte <b>{teamWeekBreaks}</b> breaks (target 20).
          </>
        )}
      </p>
    </section>
  );
}
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { calcLevel, titleFor, UNLOCKS } from "../lib/levels";
import { dayKey } from "../lib/date";
import { loadState, saveState, type Owned, type OwnedKey } from "./storage";
import { supabase } from "../lib/supabase";

export type FocusPhase = "idle" | "running" | "paused" | "complete";
export type ShopResult = "ok" | "owned" | "poor" | "locked";
export type LevelUpInfo = { level: number; bonus: number; title: string; unlocked: string[] };

const FRESH_NOTE = "Stickman abhi fresh hai 😊";
const TIRED_NOTE = "😩 Stickman jhuk gaya hai — break mission se fresh karo!";
const UPGRADE_NOTE = "🎉 Office upgrade lag gaya! Stickman khush hai.";
const POOR_NOTE = "🪙 Coins kam hain — pehle break mission complete karo, 100 coins milenge!";
const MISSION_DONE_NOTE = "😄 Stickman fresh hai — break kaam kar gaya!";

const READY_STATUS = "Ready ho? Task par focus karo, stickman tumhare sath kaam karega.";
const PAUSED_STATUS = "⏸️ Ruka hua hai. Saans lo, phir wapas aao.";
const COMPLETE_STATUS = "✅ Focus complete! Stickman thak gaya hai — ab 2-minute ki break mission khelo.";

type AppContextValue = {
  coins: number;
  streak: number;
  breaksToday: number;
  totalBreaks: number;
  owned: Owned;
  level: number;
  levelTitle: string;

  roomNote: string;
  celebrateKey: number;
  buyUpgrade: (key: OwnedKey, price: number, minLevel?: number) => ShopResult;

  task: string;
  setTask: (value: string) => void;
  durationSec: number;
  setDuration: (sec: number) => void;
  remainingSec: number;
  focusPhase: FocusPhase;
  slouch: number;
  focusStatus: string;
  focusBtnLabel: string;
  toggleFocus: () => void;
  resetFocus: () => void;

  missionUnlocked: boolean;
  completeMission: (gameCoins: number) => void;

  levelUp: LevelUpInfo | null;
  closeLevelUp: () => void;

  gameModeOpen: boolean;
  openGameMode: () => void;
  closeGameMode: () => void;
  completeWorld: (gameCoins: number) => void;

  /* Phase 5: auth + cloud sync (null supabase => guest-only, fully playable) */
  user: { id: string; email: string | null } | null;
  authLoading: boolean;
  isSupabaseConfigured: boolean;
  teamCode: string;
  setTeamCode: (code: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  leaderboardRefreshKey: number;
  bumpLeaderboard: () => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [saved] = useState(loadState);
  const [coins, setCoins] = useState(saved.coins);
  const [user, setUser] = useState<{ id: string; email: string | null } | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(!!supabase);
  const [teamCode, setTeamCodeState] = useState<string>("");
  const [leaderboardRefreshKey, setLeaderboardRefreshKey] = useState(0);
  const [streak, setStreak] = useState(saved.streak);
  const [breaksToday, setBreaksToday] = useState(saved.breaks);
  const [breaksDate, setBreaksDate] = useState(saved.breaksDate);
  const [totalBreaks, setTotalBreaks] = useState(saved.totalBreaks);
  const [owned, setOwnedState] = useState<Owned>(saved.owned);
  const [levelSeen, setLevelSeen] = useState(saved.levelSeen);
  const levelSeenRef = useRef(saved.levelSeen);
  const [lastBreakDay, setLastBreakDay] = useState(saved.lastBreakDay);
  const lastBreakDayRef = useRef(saved.lastBreakDay);
  const [rested, setRestFromMission] = useState(false);

  const cloudReadyRef = useRef(false);
  const hydratingRef = useRef(false);
  const userRef = useRef<{ id: string; email: string | null } | null>(null);
  userRef.current = user;

  const [roomNote, setRoomNote] = useState(FRESH_NOTE);
  const [celebrateKey, setCelebrateKey] = useState(0);
  const [levelUp, setLevelUp] = useState<LevelUpInfo | null>(null);
  const [gameModeOpen, setGameModeOpen] = useState(false);

  const [task, setTask] = useState("Flutter app ka bug fix karna");
  const [durationSec, setDurationSec] = useState(10);
  const [remainingSec, setRemainingSec] = useState(10);
  const [focusPhase, setFocusPhase] = useState<FocusPhase>("idle");
  const [missionUnlocked, setMissionUnlocked] = useState(false);
  const endsAtRef = useRef(0);

  const level = calcLevel(totalBreaks);
  const levelTitle = titleFor(level);

  useEffect(() => {
    saveState({
      coins,
      streak,
      breaks: breaksToday,
      owned,
      levelSeen,
      lastBreakDay,
      totalBreaks,
      breaksDate,
    });
  }, [coins, streak, breaksToday, owned, levelSeen, lastBreakDay, totalBreaks, breaksDate]);

  // ---------- Phase 5: auth listener + cloud hydration ----------
  const loadProfile = useCallback(async (userId: string) => {
    if (!supabase) return;
    hydratingRef.current = true;
    cloudReadyRef.current = false;
    try {
      const { data, error } = await supabase!
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();
      if (error) {
        console.error("profile load failed:", error);
        hydratingRef.current = false;
        return;
      }
      const today = dayKey();
      if (!data) {
        // Cloud empty: upload local state.
        const payload = {
          id: userId,
          display_name: userRef.current?.email ?? null,
          team_code: null,
          coins,
          streak,
          total_breaks: totalBreaks,
          breaks_today: breaksToday,
          breaks_date: breaksDate || null,
          level: calcLevel(totalBreaks),
          owned,
          updated_at: new Date().toISOString(),
        };
        await supabase!.from("profiles").upsert(payload);
        setTeamCodeState("");
      } else {
        setCoins(typeof data.coins === "number" ? data.coins : coins);
        setStreak(typeof data.streak === "number" ? data.streak : streak);
        const cloudBreaksDate = typeof data.breaks_date === "string" ? data.breaks_date : "";
        setBreaksDate(cloudBreaksDate);
        setLastBreakDay(cloudBreaksDate);
        lastBreakDayRef.current = cloudBreaksDate;
        const cloudToday = cloudBreaksDate === today;
        setBreaksToday(cloudToday ? (typeof data.breaks_today === "number" ? data.breaks_today : 0) : 0);
        setTotalBreaks(typeof data.total_breaks === "number" ? data.total_breaks : totalBreaks);
        setOwnedState(
          data.owned && typeof data.owned === "object" ? (data.owned as Owned) : owned,
        );
        const cloudLevel =
          typeof data.level === "number" && data.level >= 1 ? data.level : calcLevel(totalBreaks);
        levelSeenRef.current = cloudLevel;
        setLevelSeen(cloudLevel);
        setTeamCodeState(typeof data.team_code === "string" ? data.team_code : "");
      }
    } catch (err) {
      console.error("profile sync error:", err);
    } finally {
      window.setTimeout(() => {
        hydratingRef.current = false;
        cloudReadyRef.current = true;
      }, 50);
    }
  }, [coins, streak, breaksToday, breaksDate, totalBreaks, owned]);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    let mounted = true;
    supabase.auth.getSession().then(({ data }: { data: { session: { user: { id: string; email?: string | null } } | null } }) => {
      if (!mounted) return;
      const s = data.session;
      const u = s ? { id: s.user.id, email: s.user.email ?? null } : null;
      setUser(u);
      setAuthLoading(false);
      if (u) void loadProfile(u.id);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event: string, session: { user: { id: string; email?: string | null } } | null) => {
      const u = session ? { id: session.user.id, email: session.user.email ?? null } : null;
      setUser(u);
      if (u) void loadProfile(u.id);
      else {
        cloudReadyRef.current = false;
        hydratingRef.current = false;
        setTeamCodeState("");
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced cloud save whenever relevant state changes (only when logged in + ready).
  useEffect(() => {
    const client = supabase;
    if (!client || !user || hydratingRef.current || !cloudReadyRef.current) return;
    const timer = window.setTimeout(() => {
      const u = userRef.current;
      if (!u) return;
      void client.from("profiles").upsert({
        id: u.id,
        display_name: u.email,
        team_code: teamCode || null,
        coins,
        streak,
        total_breaks: totalBreaks,
        breaks_today: breaksToday,
        breaks_date: breaksDate || null,
        level,
        owned,
        updated_at: new Date().toISOString(),
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [coins, streak, breaksToday, breaksDate, totalBreaks, owned, level, teamCode, user]);

  // Level-up detection: pay the bonus once per new level, even on a seeded reload.
  // The ref updates before state so React StrictMode's double effect run cannot pay twice.
  useEffect(() => {
    if (level <= levelSeenRef.current) return;
    const bonus = level * 50;
    levelSeenRef.current = level;
    setLevelSeen(level);
    setCoins((prev) => prev + bonus);
    setLevelUp({
      level,
      bonus,
      title: titleFor(level),
      unlocked: UNLOCKS.filter((u) => u.lv === level).map((u) => u.text),
    });
    setCelebrateKey((k) => k + 1);
  }, [level]);

  // Timestamp based countdown: tab throttling does not drift the end time.
  useEffect(() => {
    if (focusPhase !== "running") return;
    const id = window.setInterval(() => {
      const msLeft = endsAtRef.current - Date.now();
      const rem = Math.max(0, Math.ceil(msLeft / 1000));
      if (rem <= 0) {
        window.clearInterval(id);
        setRemainingSec(0);
        setFocusPhase("complete");
        setMissionUnlocked(true);
        setRoomNote(TIRED_NOTE);
      } else {
        setRemainingSec((prev) => (prev === rem ? prev : rem));
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [focusPhase]);

  const setDuration = useCallback(
    (sec: number) => {
      if (focusPhase === "running") return;
      setDurationSec(sec);
      setRemainingSec(sec);
    },
    [focusPhase],
  );

  const toggleFocus = () => {
    if (focusPhase === "running") {
      const rem = Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000));
      if (rem <= 0) return; // the ticking effect finishes the session
      setRemainingSec(rem);
      setFocusPhase("paused");
      return;
    }
    if (focusPhase === "complete") {
      const dur = durationSec;
      endsAtRef.current = Date.now() + dur * 1000;
      setRemainingSec(dur);
      setRestFromMission(false);
      setFocusPhase("running");
      return;
    }
    const startRem = remainingSec > 0 ? remainingSec : durationSec;
    endsAtRef.current = Date.now() + startRem * 1000;
    setRemainingSec(startRem);
    setRestFromMission(false);
    setFocusPhase("running");
  };

  const resetFocus = () => {
    setFocusPhase("idle");
    setRemainingSec(durationSec);
    setRestFromMission(false);
    setRoomNote(FRESH_NOTE);
  };

  const buyUpgrade = (key: OwnedKey, price: number, minLevel = 1): ShopResult => {
    if (owned[key]) return "owned";
    if (level < minLevel) return "locked";
    if (coins < price) {
      setRoomNote(POOR_NOTE);
      return "poor";
    }
    setOwnedState((prev) => ({ ...prev, [key]: true }));
    setCoins((prev) => prev - price);
    setRoomNote(UPGRADE_NOTE);
    setCelebrateKey((k) => k + 1);
    return "ok";
  };

  const completeMission = useCallback((gameCoins: number) => {
    const today = dayKey();
    setCoins((prev) => prev + 100 + gameCoins);
    setTotalBreaks((prev) => prev + 1);
    setBreaksToday((prev) => prev + 1);
    setBreaksDate(today);
    if (lastBreakDayRef.current !== today) {
      lastBreakDayRef.current = today;
      setLastBreakDay(today);
      setStreak((prev) => prev + 1);
    }
    setRestFromMission(true);
    setRoomNote(MISSION_DONE_NOTE);
    setCelebrateKey((k) => k + 1);
    // Phase 5: log a break for team challenges when logged in.
    const u = userRef.current;
    if (supabase && u) {
      void supabase.from("breaks_log").insert({ user_id: u.id });
    }
    setLeaderboardRefreshKey((k) => k + 1);
  }, []);

  const closeLevelUp = useCallback(() => setLevelUp(null), []);
  const openGameMode = useCallback(() => setGameModeOpen(true), []);
  const closeGameMode = useCallback(() => setGameModeOpen(false), []);
  const completeWorld = useCallback((gameCoins: number) => {
    if (gameCoins > 0) setCoins((prev) => prev + gameCoins);
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<string | null> => {
    if (!supabase) return "Backend configure nahi hai.";
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? error.message : null;
  }, []);

  const signUp = useCallback(async (email: string, password: string): Promise<string | null> => {
    if (!supabase) return "Backend configure nahi hai.";
    const { error } = await supabase.auth.signUp({ email, password });
    return error ? error.message : null;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    cloudReadyRef.current = false;
    hydratingRef.current = false;
  }, []);

  const setTeamCode = useCallback(async (code: string) => {
    const trimmed = code.trim();
    setTeamCodeState(trimmed);
    const u = userRef.current;
    if (supabase && u) {
      await supabase.from("profiles").update({ team_code: trimmed || null }).eq("id", u.id);
    }
    setLeaderboardRefreshKey((k) => k + 1);
  }, []);

  const bumpLeaderboard = useCallback(() => setLeaderboardRefreshKey((k) => k + 1), []);

  const slouch =
    focusPhase === "idle" || rested
      ? 0
      : Math.min(1, Math.max(0, (durationSec - remainingSec) / durationSec));

  let focusStatus = READY_STATUS;
  let focusBtnLabel = "▶️ Focus shuru karo";
  if (focusPhase === "running") {
    focusStatus = `🎯 Focus: ${task.trim() || "tumhara task"} — stickman bhi kaam kar raha hai.`;
    focusBtnLabel = "⏸️ Pause karo";
  } else if (focusPhase === "paused") {
    focusStatus = PAUSED_STATUS;
    focusBtnLabel = "▶️ Dobara shuru karo";
  } else if (focusPhase === "complete") {
    focusStatus = COMPLETE_STATUS;
    focusBtnLabel = "▶️ Naya focus session";
  }

  const value: AppContextValue = {
    coins,
    streak,
    breaksToday,
    totalBreaks,
    owned,
    level,
    levelTitle,
    roomNote,
    celebrateKey,
    buyUpgrade,
    task,
    setTask,
    durationSec,
    setDuration,
    remainingSec,
    focusPhase,
    slouch,
    focusStatus,
    focusBtnLabel,
    toggleFocus,
    resetFocus,
    missionUnlocked,
    completeMission,
    levelUp,
    closeLevelUp,
    gameModeOpen,
    openGameMode,
    closeGameMode,
    completeWorld,
    user,
    authLoading,
    isSupabaseConfigured: !!supabase,
    teamCode,
    setTeamCode,
    signIn,
    signUp,
    signOut,
    leaderboardRefreshKey,
    bumpLeaderboard,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

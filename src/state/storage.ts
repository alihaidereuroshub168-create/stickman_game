import { calcLevel } from "../lib/levels";
import { dayKey } from "../lib/date";

export const STORAGE_KEY = "stickbreak_v1";

export type OwnedKey = "plant" | "chair" | "coffee" | "trophy";
export type Owned = Partial<Record<OwnedKey, boolean>>;

export type SavedState = {
  coins: number;
  streak: number;
  /** Breaks completed today (resets when breaksDate is not today). */
  breaks: number;
  owned: Owned;
  levelSeen: number;
  /** Local YYYY-MM-DD of the last completed break mission; used for the streak day check. */
  lastBreakDay: string;
  /** Lifetime completed break missions; the level never drops when breaks resets for a new day. */
  totalBreaks: number;
  /** Local YYYY-MM-DD that `breaks` belongs to. */
  breaksDate: string;
};

const OWNED_KEYS: OwnedKey[] = ["plant", "chair", "coffee", "trophy"];

function nonNegativeInt(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

function sanitizeOwned(raw: unknown): Owned {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Owned = {};
  for (const key of OWNED_KEYS) {
    if (src[key]) out[key] = true;
  }
  return out;
}

export function loadState(): SavedState {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") as Record<string, unknown>;
    const today = dayKey();
    const coins = nonNegativeInt(raw.coins, 0);
    const streak = nonNegativeInt(raw.streak, 0);
    const breaksRaw = nonNegativeInt(raw.breaks, 0);
    const owned = sanitizeOwned(raw.owned);
    const lastBreakDay = typeof raw.lastBreakDay === "string" ? raw.lastBreakDay : "";
    // Migration: older saves have no totalBreaks, so the lifetime count starts from `breaks`.
    const totalRaw = raw.totalBreaks;
    const totalBreaks =
      typeof totalRaw === "number" && Number.isFinite(totalRaw) && totalRaw >= 0
        ? Math.floor(totalRaw)
        : breaksRaw;
    // Older saves have no breaksDate; their breaks belong to lastBreakDay.
    const breaksDate = typeof raw.breaksDate === "string" ? raw.breaksDate : lastBreakDay;
    const breaks = breaksDate === today ? breaksRaw : 0;
    const levelSeenRaw = raw.levelSeen;
    const levelSeen =
      typeof levelSeenRaw === "number" && Number.isFinite(levelSeenRaw) && levelSeenRaw >= 1
        ? Math.floor(levelSeenRaw)
        : calcLevel(totalBreaks);
    return { coins, streak, breaks, owned, levelSeen, lastBreakDay, totalBreaks, breaksDate };
  } catch {
    return {
      coins: 0,
      streak: 0,
      breaks: 0,
      owned: {},
      levelSeen: 1,
      lastBreakDay: "",
      totalBreaks: 0,
      breaksDate: "",
    };
  }
}

export function saveState(state: SavedState): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        coins: state.coins,
        streak: state.streak,
        breaks: state.breaks,
        owned: state.owned,
        levelSeen: state.levelSeen,
        lastBreakDay: state.lastBreakDay,
        totalBreaks: state.totalBreaks,
        breaksDate: state.breaksDate,
      }),
    );
  } catch {
    // Storage can be full or blocked; the app still works for this session.
  }
}

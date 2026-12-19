export function calcLevel(totalBreaks: number): number {
  return 1 + Math.floor(totalBreaks / 3);
}

export const TITLES: [number, string][] = [
  [10, "👑 Posture Master"],
  [7, "🌟 Star Collector"],
  [5, "⏰ Deadline Dodger"],
  [3, "🐛 Bug Hunter"],
  [2, "💪 Break Pro"],
  [1, "🌱 Fresh Developer"],
];

export function titleFor(level: number): string {
  for (const [minLevel, title] of TITLES) {
    if (level >= minLevel) return title;
  }
  return TITLES[TITLES.length - 1][1];
}

/** Level unlocks shown in the Level Rewards card and the LEVEL UP overlay (prototype v8 text). */
export const UNLOCKS: { lv: number; text: string }[] = [
  { lv: 2, text: "☕ Coffee Machine shop mein unlock" },
  { lv: 3, text: "🐛 Game Mode: Bug tez + HP 4, title Bug Hunter" },
  { lv: 4, text: "❤️ Game Mode mein extra heart (4 hearts)" },
  { lv: 5, text: "👹 BOSS: Mr. Deadline (bara Bug, HP 5, +80 coins)" },
  { lv: 7, text: "🧢 Golden cap skin + title Star Collector" },
  { lv: 10, text: "👑 Golden office theme + title Posture Master" },
];

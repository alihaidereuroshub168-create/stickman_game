import { useApp } from "../state/store";
import { UNLOCKS } from "../lib/levels";

export default function LevelRewardsCard() {
  const { level, levelTitle, totalBreaks } = useApp();
  const into = totalBreaks % 3;
  const remaining = 3 - into;

  return (
    <section className="card">
      <h2>
        ⭐ Level Rewards <span className="badge">naya v8</span>
      </h2>
      <p className="sub" id="levelProgress">
        Level <b>{level}</b> — {levelTitle} · Agle level ke liye <b>{remaining} aur break mission</b> (har 3
        breaks = Level +1, bonus 🪙 Level×50)
      </p>
      <div className="bar">
        <i id="levelBar" style={{ width: `${(into / 3) * 100}%` }}></i>
      </div>
      <ul className="unlockList" id="unlockList">
        {UNLOCKS.map((u) => {
          const open = level >= u.lv;
          return (
            <li key={u.lv} className={open ? "open" : "locked"}>
              {open ? "✅" : "🔒"} Level {u.lv} — {u.text}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

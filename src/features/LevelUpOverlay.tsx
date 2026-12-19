import { useEffect, useState } from "react";
import { useApp } from "../state/store";

const CONFETTI_COLORS = ["#22d3ee", "#a78bfa", "#fbbf24", "#34d399", "#fb7185"];

type Piece = { id: number; left: number; bg: string; dur: number; delay: number };

export default function LevelUpOverlay() {
  const { levelUp, closeLevelUp } = useApp();
  const [pieces, setPieces] = useState<Piece[]>([]);

  useEffect(() => {
    if (!levelUp) {
      setPieces([]);
      return;
    }
    const next: Piece[] = [];
    for (let i = 0; i < 50; i++) {
      next.push({
        id: i,
        left: Math.random() * 100,
        bg: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        dur: 1.6 + Math.random() * 1.8,
        delay: Math.random() * 0.5,
      });
    }
    setPieces(next);
    const t = window.setTimeout(() => setPieces([]), 4200);
    return () => window.clearTimeout(t);
  }, [levelUp]);

  if (!levelUp) return null;

  return (
    <div id="levelUpOverlay" className="show">
      {pieces.map((p) => (
        <div
          key={p.id}
          className="confetti"
          style={{
            left: `${p.left}vw`,
            background: p.bg,
            animationDuration: `${p.dur}s`,
            animationDelay: `${p.delay}s`,
          }}
        ></div>
      ))}
      <div className="levelUpCard">
        <div style={{ fontSize: 54 }}>🎉</div>
        <div className="big" id="luBig">
          ⭐ LEVEL {levelUp.level}!
        </div>
        <div className="ttl" id="luTitle">
          {levelUp.title}
        </div>
        <p id="luText">
          Bonus <b>+{levelUp.bonus} coins</b> mile! 🎉
          {levelUp.unlocked.length > 0 && (
            <>
              <br />
              <br />
              🔓 Nayi unlock:
              <br />
              {levelUp.unlocked.map((u, i) => (
                <span key={i}>
                  {i > 0 && <br />}
                  {u}
                </span>
              ))}
            </>
          )}
        </p>
        <button className="goldBtn" id="luBtn" onClick={closeLevelUp}>
          🔥 Zabardast!
        </button>
      </div>
    </div>
  );
}

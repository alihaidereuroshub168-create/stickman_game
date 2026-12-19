import { AppProvider, useApp } from "./state/store";
import OfficeCard from "./features/OfficeCard";
import MissionCard from "./features/MissionCard";
import FocusTimer from "./features/FocusTimer";
import LeaderboardCard from "./features/LeaderboardCard";
import AuthCard from "./features/AuthCard";
import GameModeCard from "./features/GameModeCard";
import LevelRewardsCard from "./features/LevelRewardsCard";
import LevelUpOverlay from "./features/LevelUpOverlay";
import GameModeOverlay from "./features/GameModeOverlay";

function Header() {
  const { coins, streak, level, levelTitle } = useApp();
  return (
    <header>
      <div className="logo">
        <div className="logoMark">🧍</div>
        <div>
          <h1>
            StickBreak <span>Quest</span>
          </h1>
          <div className="tag">
            Focus karo. Khelo. Body reset. — 3D office + 3D mission + 🕹️ Open World Game + ⭐ Level
            Rewards
          </div>
        </div>
      </div>
      <div className="stats">
        <div className="stat">
          <b id="coinVal">🪙 {coins}</b>
          <small>Coins</small>
        </div>
        <div className="stat">
          <b id="streakVal">🔥 {streak}</b>
          <small>Day streak</small>
        </div>
        <div className="stat">
          <b id="levelVal">⭐ {level}</b>
          <small id="levelTitle">{levelTitle}</small>
        </div>
      </div>
    </header>
  );
}

function DemoStepsCard() {
  return (
    <section className="card">
      <h2>💡 Sir ko demo kaise dikhana hai</h2>
      <p className="sub" style={{ marginBottom: 0 }}>
        1️⃣ Focus timer 10-second demo par chalao — stickman jhukta dikhega.
        <br />
        2️⃣ Mission unlock ho to 3D mission khelo — har movement 3 dafa.
        <br />
        3️⃣ Mission complete par coins milenge, 3D office mein Plant khareed kar dikhao.
        <br />
        4️⃣ Aakhir mein leaderboard aur privacy wala point:{" "}
        <i>"Sir, camera processing browser ke andar hogi, video device se bahar nahi jayegi."</i>
      </p>
    </section>
  );
}

function AppShell() {
  const { gameModeOpen } = useApp();
  return (
    <>
      <div className="wrap">
        <Header />
        <div className="grid">
          <div>
            <OfficeCard />
            <MissionCard />
          </div>
          <div>
            <FocusTimer />
            <AuthCard />
            <LeaderboardCard />
            <GameModeCard />
            <LevelRewardsCard />
            <DemoStepsCard />
          </div>
        </div>
        <footer>
          StickBreak Quest — Prototype v8 (clickable demo, backend nahi hai; coins/streak is browser mein save
          hote hain)
          <br />
          Ye wellness tool hai, medical diagnosis nahi.
        </footer>
      </div>
      <LevelUpOverlay />
      {gameModeOpen && <GameModeOverlay />}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

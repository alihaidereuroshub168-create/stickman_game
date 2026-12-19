import { useApp } from "../state/store";

export default function GameModeCard() {
  const { openGameMode } = useApp();
  return (
    <section className="card">
      <h2>
        🕹️ Open World Game Mode <span className="badge">IGI-style · naya v8</span>
      </h2>
      <p className="sub">
        Poori screen par 3D game: apna stickman <b>WASD</b> se office aur city mein ghoomao, mouse drag se
        camera ghumao, coins collect karo, <b>Bug</b> ko squat-attack (F) se harao, Golden Star uthao aur desk
        par wapas aa kar mission complete karo. Mini-map aur objective HUD bilkul real game jaisa.
      </p>
      <div className="row">
        <button className="violet" id="gameModeBtn" onClick={openGameMode}>
          🎮 Game Mode kholo (full screen)
        </button>
      </div>
      <p className="note">
        Controls: WASD chalo · Shift bhaago · Space jump · F squat-attack · mouse drag camera · Esc band karo.
        Mobile par on-screen buttons aayenge.
      </p>
    </section>
  );
}

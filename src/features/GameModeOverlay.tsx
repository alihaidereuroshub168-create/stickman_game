import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useApp } from "../state/store";
import { buildWorld, type WorldController } from "../three/worldScene";

const FIRST_OBJECTIVE = "🪙 5 coins collect karo (office + city mein phailay hain)";
const RENDER_FAILED_TEXT = "3D load nahi hua — Chrome mein hardware acceleration ON karo.";
const TOUCH_KEYS: (string | null)[] = [
  null,
  "KeyW",
  null,
  "KeyA",
  "KeyS",
  "KeyD",
  "Space",
  "KeyF",
  "ShiftLeft",
];
const TOUCH_LABELS: Record<string, string> = {
  KeyW: "▲",
  KeyA: "◀",
  KeyS: "▼",
  KeyD: "▶",
  Space: "⤒",
  KeyF: "🦵",
  ShiftLeft: "⚡",
};

export default function GameModeOverlay() {
  const { level, closeGameMode, completeWorld } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<WorldController | null>(null);
  const levelRef = useRef(level);
  levelRef.current = level;
  const completeRef = useRef(completeWorld);
  completeRef.current = completeWorld;
  const closeRef = useRef(closeGameMode);
  closeRef.current = closeGameMode;

  const [objective, setObjective] = useState(FIRST_OBJECTIVE);
  const [stats, setStats] = useState({ coins: 0, hearts: 3, maxHearts: 3 });
  const [msg, setMsg] = useState("");
  const [msgVisible, setMsgVisible] = useState(false);
  const [failed, setFailed] = useState(false);

  /* build the world, start it, and dispose everything on close */
  useEffect(() => {
    const canvas = canvasRef.current;
    const mapCanvas = mapRef.current;
    if (!canvas || !mapCanvas) return;
    let controller: WorldController;
    try {
      controller = buildWorld(canvas, mapCanvas, {
        getLevel: () => levelRef.current,
        onObjective: (text) => setObjective(text),
        onStats: (coins, hearts, maxHearts) => setStats({ coins, hearts, maxHearts }),
        onMsg: (text) => {
          if (text === "") {
            setMsgVisible(false);
          } else {
            setMsg(text);
            setMsgVisible(true);
          }
        },
        onComplete: (gameCoins) => completeRef.current(gameCoins),
      });
    } catch (err) {
      console.error("Open World could not start:", err);
      setFailed(true);
      return;
    }
    controllerRef.current = controller;
    if (!controller.renderOk) setFailed(true);
    if (import.meta.env.DEV) {
      (window as unknown as { __sbWorld?: WorldController }).__sbWorld = controller;
    }
    controller.start();
    return () => {
      controllerRef.current = null;
      if (import.meta.env.DEV) {
        delete (window as unknown as { __sbWorld?: WorldController }).__sbWorld;
      }
      controller.dispose();
    };
  }, []);

  /* body scroll lock while the full-screen overlay is open */
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  /* game keys: captured before the page/mission listeners, so they never leak or scroll the page */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.code === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      controllerRef.current?.setKey(e.code, true);
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(e.code) >= 0) {
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      controllerRef.current?.setKey(e.code, false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
    };
  }, []);

  const touchDown = (code: string) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    controllerRef.current?.setKey(code, true);
  };
  const touchUp = (code: string) => () => {
    controllerRef.current?.setKey(code, false);
  };

  const heartsStr = Array.from({ length: stats.maxHearts }, (_, i) => (i < stats.hearts ? "❤️" : "🖤")).join(
    "",
  );

  return (
    <div id="gameModeOverlay" className="open">
      <canvas id="world3d" ref={canvasRef}></canvas>
      <div className="gmHud" id="gmObjective">
        <small>🎯 Mission</small>
        <span id="gmObjectiveText">{failed ? RENDER_FAILED_TEXT : objective}</span>
      </div>
      <div className="gmHud" id="gmStats">
        🪙 {stats.coins} &nbsp; {heartsStr}
      </div>
      <button className="ghost gmHud" id="gmClose" onClick={closeGameMode}>
        ✕ Band karo (Esc)
      </button>
      <div className="gmHud" id="gmMsg" style={{ opacity: msgVisible ? 1 : 0 }}>
        {msg}
      </div>
      <canvas id="gmMap" width={140} height={140} ref={mapRef}></canvas>
      <div className="gmHud" id="gmHint">
        WASD chalo · Shift bhaago · Space jump · F squat-attack · Mouse drag = camera
      </div>
      <div className="gmTouch">
        {TOUCH_KEYS.map((code, i) =>
          code === null ? (
            <span key={i}></span>
          ) : (
            <button
              key={i}
              data-gk={code}
              onPointerDown={touchDown(code)}
              onPointerUp={touchUp(code)}
              onPointerLeave={touchUp(code)}
            >
              {TOUCH_LABELS[code]}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

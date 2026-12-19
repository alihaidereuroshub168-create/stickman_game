import { useEffect, useRef, useState } from "react";
import { useApp } from "../state/store";
import type { OwnedKey } from "../state/storage";
import { buildOffice, type OfficeController } from "../three/officeScene";

const SHOP_ITEMS: {
  key: OwnedKey;
  icon: string;
  name: string;
  note: string;
  price: number;
  minLevel?: number;
}[] = [
  { key: "plant", icon: "🪴", name: "Plant", note: "Office fresh lagega", price: 50 },
  { key: "chair", icon: "🪑", name: "Ergo Chair", note: "Posture ka dost", price: 100 },
  { key: "coffee", icon: "☕", name: "Coffee Machine", note: "Level 2 par unlock", price: 120, minLevel: 2 },
  { key: "trophy", icon: "🏆", name: "Trophy Shelf", note: "Streak ka saboot", price: 150 },
];

export default function OfficeCard() {
  const { owned, level, roomNote, buyUpgrade, celebrateKey, slouch, focusPhase } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<OfficeController | null>(null);
  const [spin, setSpin] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const hooksRef = useRef({ slouch, typing: false, level });
  hooksRef.current = { slouch, typing: focusPhase === "running", level };
  const ownedRef = useRef(owned);
  ownedRef.current = owned;
  const spinRef = useRef(spin);
  spinRef.current = spin;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let controller: OfficeController;
    try {
      controller = buildOffice(canvas, {
        getSlouch: () => hooksRef.current.slouch,
        isTyping: () => hooksRef.current.typing,
        getLevel: () => hooksRef.current.level,
      });
    } catch (err) {
      console.error("3D office could not start:", err);
      setWebglFailed(true);
      return;
    }
    controllerRef.current = controller;
    controller.setOwned(ownedRef.current);
    controller.setSpin(spinRef.current);
    return () => {
      controllerRef.current = null;
      controller.dispose();
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setOwned(owned);
  }, [owned]);

  useEffect(() => {
    controllerRef.current?.setSpin(spin);
  }, [spin]);

  const firstCelebrate = useRef(true);
  useEffect(() => {
    if (firstCelebrate.current) {
      firstCelebrate.current = false;
      if (celebrateKey === 0) return;
    }
    if (celebrateKey > 0) controllerRef.current?.celebrate(3000);
  }, [celebrateKey]);

  return (
    <section className="card">
      <h2>
        🏢 Tumhara Real 3D Stickman Office <span className="badge">3D · Three.js</span>
      </h2>
      <p className="sub">
        Poora office hai: team ki desks, windows se city view, whiteboard, sofa, bookshelf — aur beech
        mein tumhara stickman. Focus lamba ho to jhuk jata hai, mission complete karo to celebrate karta
        hai. Coins se office upgrade karo.
      </p>
      <canvas id="room3d" ref={canvasRef}></canvas>
      {webglFailed && (
        <p className="note" style={{ marginTop: 8 }}>
          3D nahi chal saka — Chrome mein hardware acceleration on karo aur page reload karo.
        </p>
      )}
      <div className="roomBar">
        <button className="ghost" id="rotateBtn" onClick={() => setSpin((s) => !s)}>
          {spin ? "⏸️ Ghumana roko" : "🔄 Room ghumao"}
        </button>
        <span className="note" id="roomNote" style={{ margin: 0 }}>
          {roomNote}
        </span>
      </div>
      <div className="shop">
        {SHOP_ITEMS.map((item) => {
          const isOwned = !!owned[item.key];
          const minLevel = item.minLevel ?? 1;
          const locked = !isOwned && level < minLevel;
          const label = isOwned
            ? "✅ Lag gaya"
            : locked
              ? `🔒 Level ${minLevel} par unlock`
              : `🪙 ${item.price} — Lagao`;
          return (
            <div className="item" key={item.key}>
              <div className="ic">{item.icon}</div>
              <b>{item.name}</b>
              <small>{item.note}</small>
              <button
                className="goldBtn"
                data-buy={item.key}
                data-price={item.price}
                data-level={item.minLevel}
                disabled={isOwned || locked}
                onClick={() => buyUpgrade(item.key, item.price, minLevel)}
              >
                {label}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

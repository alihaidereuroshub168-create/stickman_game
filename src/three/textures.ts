import * as THREE from "three";

function canvasTexture(
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d");
  if (c) draw(c, w, h);
  const tx = new THREE.CanvasTexture(cv);
  tx.colorSpace = THREE.SRGBColorSpace;
  return tx;
}

export function makeFloorTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = "#9a6b43";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#a5764d" : "#8f623c";
      c.fillRect(0, i * 64, w, 62);
      c.strokeStyle = "rgba(60,35,15,.55)";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, i * 64);
      c.lineTo(w, i * 64);
      c.stroke();
      c.beginPath();
      c.moveTo((i * 173) % w, i * 64);
      c.lineTo((i * 173) % w, i * 64 + 64);
      c.stroke();
      c.strokeStyle = "rgba(255,230,190,.16)";
      c.lineWidth = 2;
      for (let j = 0; j < 4; j++) {
        c.beginPath();
        c.moveTo(0, i * 64 + 12 + j * 14);
        c.bezierCurveTo(
          w * 0.3,
          i * 64 + 8 + j * 14,
          w * 0.7,
          i * 64 + 18 + j * 14,
          w,
          i * 64 + 12 + j * 14,
        );
        c.stroke();
      }
    }
  });
}

export type SkyKind = 0 | 1 | 2 | 3;

export function makeSkyTexture(kind: SkyKind): THREE.CanvasTexture {
  return canvasTexture(512, 320, (c, w, h) => {
    const stops = [
      ["#fda4af", "#fde68a", "#fef3c7"],
      ["#7dd3fc", "#bae6fd", "#e0f2fe"],
      ["#7c3aed", "#f472b6", "#fdba74"],
      ["#0b1026", "#1e2a52", "#2b3a6b"],
    ][kind];
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, stops[0]);
    gr.addColorStop(0.65, stops[1]);
    gr.addColorStop(1, stops[2]);
    c.fillStyle = gr;
    c.fillRect(0, 0, w, h);
    if (kind === 3) {
      c.fillStyle = "#f8fafc";
      c.beginPath();
      c.arc(w - 78, 62, 30, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = stops[0];
      c.beginPath();
      c.arc(w - 58, 52, 26, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#ffffff";
      for (let si = 0; si < 70; si++) c.fillRect((si * 67) % w, (si * 41) % 150, 2.4, 2.4);
    } else {
      c.fillStyle = kind === 2 ? "#ffedd5" : "#fef9c3";
      c.beginPath();
      c.arc(w - 78, kind === 1 ? 62 : 150, kind === 1 ? 34 : 44, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "rgba(255,255,255,.9)";
    [
      [90, 60],
      [210, 44],
      [350, 74],
    ].forEach((p) => {
      c.beginPath();
      c.arc(p[0], p[1], 24, 0, Math.PI * 2);
      c.arc(p[0] + 30, p[1] + 4, 19, 0, Math.PI * 2);
      c.arc(p[0] - 30, p[1] + 5, 17, 0, Math.PI * 2);
      c.fill();
    });
    const cols = ["#64748b", "#475569", "#94a3b8", "#334155", "#7c8aa5"];
    let x = 0;
    let i = 0;
    while (x < w) {
      const bw = 44 + ((i * 37) % 38);
      const bh = 90 + ((i * 53) % 120);
      c.fillStyle = cols[i % cols.length];
      c.fillRect(x, h - bh, bw, bh);
      c.fillStyle = "rgba(254,240,138,.85)";
      for (let wy = h - bh + 12; wy < h - 14; wy += 20) {
        for (let wx = x + 7; wx < x + bw - 9; wx += 15) {
          if ((wx + wy) % 3) c.fillRect(wx, wy, 7, 9);
        }
      }
      x += bw + 6;
      i++;
    }
  });
}

export function makeLogoTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 150, (c, w, h) => {
    c.fillStyle = "#0f2a5c";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#22d3ee";
    c.lineWidth = 6;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = "#ffffff";
    c.font = "bold 74px Segoe UI, Arial";
    c.textAlign = "center";
    c.fillText("StickBreak Quest", w / 2, 96);
    c.fillStyle = "#7dd3fc";
    c.font = "30px Segoe UI, Arial";
    c.fillText("FOCUS  ·  PLAY  ·  RESET", w / 2, 134);
  });
}

export function makeBoardTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 340, (c) => {
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 512, 340);
    c.fillStyle = "#1e40af";
    c.font = "bold 40px Segoe UI, Arial";
    c.fillText("Sprint Board", 28, 54);
    c.font = "27px Segoe UI, Arial";
    c.fillStyle = "#334155";
    c.fillText("✓ Login screen done", 28, 108);
    c.fillText("✓ Break mission level 1", 28, 150);
    c.fillStyle = "#dc2626";
    c.fillText("→ Camera detection (MediaPipe)", 28, 192);
    c.fillStyle = "#059669";
    c.fillText("→ Team leaderboard", 28, 234);
    c.strokeStyle = "#f59e0b";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(30, 300);
    c.lineTo(150, 262);
    c.lineTo(260, 278);
    c.lineTo(390, 224);
    c.lineTo(480, 196);
    c.stroke();
    c.fillStyle = "#f59e0b";
    c.font = "bold 24px Segoe UI";
    c.fillText("team energy ↗", 330, 300);
  });
}

export function makeScreenTexture(title: string, accent: string): THREE.CanvasTexture {
  return canvasTexture(256, 160, (c, w) => {
    c.fillStyle = "#0b1226";
    c.fillRect(0, 0, w, 160);
    c.fillStyle = "#1e293b";
    c.fillRect(0, 0, w, 24);
    ["#fb7185", "#fbbf24", "#34d399"].forEach((col, i) => {
      c.fillStyle = col;
      c.beginPath();
      c.arc(16 + i * 20, 12, 6, 0, Math.PI * 2);
      c.fill();
    });
    c.fillStyle = "#e2e8f0";
    c.font = "bold 15px Consolas, monospace";
    c.fillText(title, 76, 17);
    const cols = [accent, "#e2e8f0", "#a78bfa", "#34d399", "#fbbf24"];
    for (let r = 0; r < 7; r++) {
      let x = 14 + ((r * 29) % 36);
      for (let s = 0; s < 3; s++) {
        const len = 34 + ((r * 41 + s * 57) % 66);
        c.fillStyle = cols[(r + s) % cols.length];
        c.fillRect(x, 40 + r * 16, len, 7);
        x += len + 12;
        if (x > w - 30) break;
      }
    }
  });
}

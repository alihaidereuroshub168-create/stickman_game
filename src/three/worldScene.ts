import * as THREE from "three";
import { buildWalkerStickman, type WalkerRig } from "./stickman";

export type WorldHooks = {
  getLevel: () => number;
  onObjective: (text: string) => void;
  onStats: (gameCoins: number, hearts: number, maxHearts: number) => void;
  /** Called with the toast text, and with "" when the toast fades. */
  onMsg: (text: string) => void;
  onComplete: (gameCoins: number) => void;
};

export type WorldDebugState = {
  objective: number;
  gameCoins: number;
  hearts: number;
  maxHearts: number;
  collected: number;
  bugHP: number;
  bugSpeed: number;
  bugReward: number;
  bugScale: number;
  bugVisible: boolean;
  bugX: number;
  bugZ: number;
  starVisible: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
  yaw: number;
  pitch: number;
  dist: number;
  keys: string[];
};

export type WorldController = {
  start: () => void;
  stop: () => void;
  setKey: (code: string, down: boolean) => void;
  dispose: () => void;
  renderOk: boolean;
  /** Test hooks (dev only via window.__sbWorld); read the game state and move the player. */
  debugState: () => WorldDebugState;
  debugTeleport: (x: number, z: number) => void;
};

type Obstacle = { x: number; z: number; hw: number; hd: number };
type Npc = { rig: WalkerRig; phase: number; seated: boolean; t: number };
type Coin = { m: THREE.Mesh; taken: boolean };
type Spot = { x: number; z: number };

const BOUND = 26;
const OBJECTIVES: string[] = [
  "🪙 5 coins collect karo (office + city mein phailay hain)",
  "🐛 Bug ko dhundo aur F dabaa kar 3 squat-attack se harao",
  "🌟 Golden Star uthao (+25 coins)",
  "🏢 Apni desk (neelay circle) par wapas jao — mission complete +100 🪙",
];

export function buildWorld(
  canvas: HTMLCanvasElement,
  mapCanvas: HTMLCanvasElement,
  hooks: WorldHooks,
): WorldController {
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.shadowMap.enabled = true;
    // PCFSoftShadowMap was removed from Three.js r187; PCFShadowMap is the supported soft-shadow path.
    renderer.shadowMap.type = THREE.PCFShadowMap;
  } catch {
    renderer = null;
  }
  const renderOk = renderer !== null;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87c5eb);
  scene.fog = new THREE.Fog(0x87c5eb, 40, 95);

  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 220);
  scene.add(new THREE.AmbientLight(0xffffff, 0.72));
  const sunLight = new THREE.DirectionalLight(0xfff2d9, 0.95);
  sunLight.position.set(18, 30, 12);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -34;
  sunLight.shadow.camera.right = 34;
  sunLight.shadow.camera.top = 34;
  sunLight.shadow.camera.bottom = -34;
  scene.add(sunLight);

  function mat(c: number): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({ color: c });
  }

  function box(
    w: number,
    h: number,
    d: number,
    c: number,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = scene,
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function cyl(
    rt: number,
    rb: number,
    h: number,
    c: number,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = scene,
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 12), mat(c));
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  function sign(text: string, w: number, h: number, bg: string, fg: string): THREE.Mesh {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 160;
    const x = c.getContext("2d")!;
    x.fillStyle = bg;
    x.fillRect(0, 0, 512, 160);
    x.fillStyle = fg;
    x.font = "bold 62px Arial";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(text, 256, 84);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
  }

  const obstacles: Obstacle[] = [];
  function addObstacle(x: number, z: number, hw: number, hd: number): void {
    obstacles.push({ x, z, hw, hd });
  }

  /* ---------- world (ported from prototype v8 buildWorld) ---------- */
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), mat(0x4d9e57));
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), mat(0xb08954));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, -6);
  floor.receiveShadow = true;
  scene.add(floor);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(70, 9), mat(0x2f3542));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.03, 14);
  road.receiveShadow = true;
  scene.add(road);
  for (let i = -6; i <= 6; i++) box(2.4, 0.04, 0.35, 0xfbbf24, i * 5, 0.06, 14);

  /* office walls (back + sides, open front) */
  box(30, 6, 0.4, 0xe8e2d4, 0, 3, -17);
  box(0.4, 6, 22, 0xded5c4, -15, 3, -6);
  box(0.4, 6, 22, 0xded5c4, 15, 3, -6);
  addObstacle(0, -17, 15, 0.5);
  addObstacle(-15, -6, 0.5, 11);
  addObstacle(15, -6, 0.5, 11);
  for (let wI = -1; wI <= 1; wI++) {
    const win = box(6, 3.4, 0.15, 0x9fd8f5, wI * 9, 3.6, -16.75);
    win.material = new THREE.MeshBasicMaterial({ color: 0xbfe6fa });
  }
  const logo = sign("StickBreak Quest", 9, 2.6, "#151b33", "#22d3ee");
  logo.position.set(0, 5.1, -16.7);
  scene.add(logo);
  const wb = sign("SPRINT BOARD ✓", 6, 1.9, "#ffffff", "#1e293b");
  wb.position.set(-14.7, 3.4, -6);
  wb.rotation.y = Math.PI / 2;
  scene.add(wb);

  /* team desks + NPCs */
  const npcs: Npc[] = [];
  const deskPos: [number, number][] = [
    [-9, -12],
    [-3, -12],
    [3, -12],
    [9, -12],
    [-9, -5],
    [9, -5],
  ];
  const shirts = [0x22d3ee, 0xa78bfa, 0x34d399, 0xf59e0b, 0xfb7185, 0x60a5fa];
  deskPos.forEach((p, idx) => {
    box(3.4, 0.18, 1.6, 0x8b5e34, p[0], 1.05, p[1]);
    box(0.18, 1.05, 1.4, 0x6b4423, p[0] - 1.5, 0.52, p[1]);
    box(0.18, 1.05, 1.4, 0x6b4423, p[0] + 1.5, 0.52, p[1]);
    box(1.5, 0.95, 0.1, 0x111827, p[0], 1.75, p[1] - 0.45);
    const scr = box(1.34, 0.8, 0.05, 0x0ea5e9, p[0], 1.75, p[1] - 0.39);
    scr.material = new THREE.MeshBasicMaterial({ color: 0x164e63 });
    addObstacle(p[0], p[1], 1.8, 0.95);
    const npc = buildWalkerStickman(shirts[idx]);
    npc.group.position.set(p[0], 0.25, p[1] + 1.35);
    npc.group.rotation.y = Math.PI;
    scene.add(npc.group);
    npcs.push({ rig: npc, phase: idx * 1.3, seated: true, t: 0 });
  });

  /* player desk zone */
  const deskZoneMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55 });
  const deskZone = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.08, 28), deskZoneMat);
  deskZone.position.set(0, 0.06, 2);
  scene.add(deskZone);
  box(3.6, 0.18, 1.7, 0x7c4a21, 0, 1.05, -0.4);
  addObstacle(0, -0.4, 1.9, 0.95);
  box(1.5, 0.95, 0.1, 0x111827, -0.85, 1.75, -0.85);
  box(1.5, 0.95, 0.1, 0x111827, 0.85, 1.75, -0.85);
  const dz = sign("TUMHARI DESK", 4.4, 1.3, "#0b1020", "#fbbf24");
  dz.position.set(0, 3.1, -1.6);
  scene.add(dz);

  /* sofa, plants, cooler */
  box(4.4, 1, 1.7, 0x7c3aed, -11.5, 0.55, 2);
  box(4.4, 1.5, 0.5, 0x6d28d9, -11.5, 1.1, 1.35);
  addObstacle(-11.5, 2, 2.3, 1);
  (
    [
      [-13.5, -15],
      [13.5, -15],
      [-13.5, 4],
      [13.5, 4],
    ] as [number, number][]
  ).forEach((p) => {
    cyl(0.45, 0.35, 0.8, 0xb45309, p[0], 0.4, p[1]);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), mat(0x16a34a));
    leaf.position.set(p[0], 1.6, p[1]);
    leaf.castShadow = true;
    scene.add(leaf);
    addObstacle(p[0], p[1], 0.6, 0.6);
  });
  cyl(0.4, 0.4, 1.5, 0xe5e7eb, 13.8, 0.75, -2);
  cyl(0.34, 0.34, 0.7, 0x38bdf8, 13.8, 1.85, -2);
  addObstacle(13.8, -2, 0.55, 0.55);

  /* city buildings + trees + lamps outside */
  const bCols = [0x64748b, 0x7c8db0, 0x9a7b4f, 0x5b7a99, 0x8a6d8f];
  for (let b = 0; b < 14; b++) {
    const bx = -42 + b * 6.5;
    const bh = 9 + ((b * 37) % 14);
    if (Math.abs(bx) < 19) continue;
    box(5.4, bh, 5.4, bCols[b % 5], bx, bh / 2, 26);
    for (let wy = 2; wy < bh - 1; wy += 2.2) {
      for (let wx = -1; wx <= 1; wx++) {
        const wm = box(0.8, 1, 0.08, 0xfde68a, bx + wx * 1.5, wy, 23.25);
        wm.material = new THREE.MeshBasicMaterial({ color: 0xfde68a });
      }
    }
  }
  (
    [
      [-20, 8],
      [20, 8],
      [-20, 20],
      [20, 20],
      [-12, 20],
      [12, 20],
    ] as [number, number][]
  ).forEach((p) => {
    cyl(0.18, 0.24, 2.2, 0x6b4423, p[0], 1.1, p[1]);
    const top = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 12), mat(0x15803d));
    top.position.set(p[0], 3.4, p[1]);
    top.castShadow = true;
    scene.add(top);
    addObstacle(p[0], p[1], 0.45, 0.45);
  });
  [-18, -6, 6, 18].forEach((x) => {
    cyl(0.09, 0.09, 4.6, 0x334155, x, 2.3, 9.2);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfde68a }),
    );
    bulb.position.set(x, 4.75, 9.2);
    scene.add(bulb);
  });
  const sunBall = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xffdf6b }),
  );
  sunBall.position.set(38, 34, -30);
  scene.add(sunBall);

  /* wandering NPC on the road */
  const walker = buildWalkerStickman(0xef4444);
  walker.group.position.set(-14, 0, 11);
  scene.add(walker.group);
  npcs.push({ rig: walker, phase: 0, seated: false, t: 0 });

  /* coins */
  const coinsArr: Coin[] = [];
  const coinGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.14, 20);
  (
    [
      [-6, -8],
      [6, -8],
      [-12, 0],
      [12, 0],
      [0, 8],
      [-8, 14],
      [8, 14],
      [0, -14],
    ] as [number, number][]
  ).forEach((p) => {
    const cn = new THREE.Mesh(
      coinGeo,
      new THREE.MeshLambertMaterial({ color: 0xfbbf24, emissive: 0x92600a }),
    );
    cn.rotation.x = Math.PI / 2;
    cn.position.set(p[0], 1.15, p[1]);
    cn.castShadow = true;
    scene.add(cn);
    coinsArr.push({ m: cn, taken: false });
  });

  /* Bug enemy (BOSS Mr. Deadline at level 5+) */
  const bug = new THREE.Group();
  const bugBody = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 14), mat(0x7c2d12));
  bugBody.scale.y = 0.78;
  bugBody.position.y = 0.95;
  bugBody.castShadow = true;
  bug.add(bugBody);
  const bugHead = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), mat(0x431407));
  bugHead.position.set(0, 1.05, 0.95);
  bug.add(bugHead);
  [-0.22, 0.22].forEach((x) => {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2222 }),
    );
    eye.position.set(x, 1.25, 1.42);
    bug.add(eye);
  });
  for (let li = 0; li < 3; li++) {
    [-1, 1].forEach((s) => {
      const leg = cyl(0.07, 0.07, 1.15, 0x431407, s * 1.05, 0.45, 0.6 - li * 0.6, bug);
      leg.rotation.z = s * 0.8;
    });
  }
  [-0.3, 0.3].forEach((x) => {
    const ant = cyl(0.04, 0.04, 0.9, 0x431407, x, 1.85, 1.1, bug);
    ant.rotation.x = -0.5;
  });
  const bugSign = sign("🐛 BUG", 2.6, 0.85, "#7f1d1d", "#ffffff");
  bugSign.position.set(0, 2.6, 0);
  bug.add(bugSign);
  bug.position.set(11, 0, 17);
  scene.add(bug);

  /* Golden Star pickup (replaces the prototype's portal marker) */
  function makeStar(): THREE.Group {
    const shape = new THREE.Shape();
    const outer = 1.05;
    const inner = 0.46;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: false });
    geo.center();
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xfbbf24, emissive: 0x92600a }));
    m.castShadow = true;
    const g = new THREE.Group();
    g.add(m);
    return g;
  }
  const star = makeStar();
  star.position.set(-11, 1.7, 17);
  scene.add(star);

  /* player (cap and shirt turn gold at L7+ / L10+, same skin colours as the office) */
  const playerRig = buildWalkerStickman(0x2563eb, 0x22d3ee);
  const player = playerRig.group;
  player.position.set(0, 0, 5);
  scene.add(player);

  /* ---------- game state ---------- */
  let keys: Record<string, boolean> = {};
  let yaw = Math.PI;
  let pitch = 0.42;
  let dist = 11;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  let hearts = 3;
  let maxHearts = 3;
  let gameCoins = 0;
  let objective = 0;
  let collected = 0;
  let vy = 0;
  let grounded = true;
  let hurtCd = 0;
  let atkCd = 0;
  let walkT = 0;
  let msgT = 0;
  let bugHP = 3;
  let bugSpeed = 2.5;
  let bugReward = 30;
  let resetTimer: number | null = null;

  function showMsg(t: string): void {
    hooks.onMsg(t);
    msgT = 2.2;
  }

  function refreshHud(): void {
    hooks.onObjective(OBJECTIVES[objective] || "Mission complete! 🎉");
    hooks.onStats(gameCoins, hearts, maxHearts);
  }

  function setObjective(n: number): void {
    objective = n;
    // Refill hearts at every new mission/objective start (4 at L4+).
    hearts = maxHearts;
    refreshHud();
    if (OBJECTIVES[n]) showMsg("🎯 Naya mission!");
  }

  function resetGame(): void {
    const lv = hooks.getLevel();
    maxHearts = lv >= 4 ? 4 : 3;
    hearts = maxHearts;
    gameCoins = 0;
    collected = 0;
    objective = 0;
    vy = 0;
    grounded = true;
    hurtCd = 0;
    atkCd = 0;
    bugHP = lv >= 5 ? 5 : lv >= 3 ? 4 : 3;
    bugSpeed = lv >= 5 ? 3.4 : lv >= 3 ? 3.1 : 2.5;
    bugReward = lv >= 5 ? 80 : 30;
    bug.scale.setScalar(lv >= 5 ? 1.55 : 1);
    OBJECTIVES[1] =
      lv >= 5
        ? "👹 BOSS Mr. Deadline ko F dabaa kar 5 squat-attack se harao (+80 🪙)"
        : "🐛 Bug ko dhundo aur F dabaa kar " + bugHP + " squat-attack se harao";
    coinsArr.forEach((c) => {
      c.taken = false;
      c.m.visible = true;
    });
    bug.visible = true;
    bug.position.set(11, 0, 17);
    star.visible = true;
    star.position.set(-11, 1.7, 17);
    player.position.set(0, 0, 5);
    player.rotation.y = 0;
    player.scale.y = 1;
    playerRig.capMat?.color.set(lv >= 7 ? 0xfbbf24 : 0x22d3ee);
    playerRig.shirtMat.color.set(lv >= 10 ? 0xf59e0b : 0x2563eb);
    yaw = Math.PI;
    pitch = 0.42;
    dist = 11;
    refreshHud();
  }

  function collide(nx: number, nz: number): boolean {
    if (Math.abs(nx) > BOUND || nz < -16.2 || nz > BOUND) return true;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (Math.abs(nx - o.x) < o.hw + 0.42 && Math.abs(nz - o.z) < o.hd + 0.42) return true;
    }
    return false;
  }

  function dist2(a: Spot, b: Spot): number {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function attack(): void {
    if (atkCd > 0 || objective !== 1) return;
    atkCd = 0.55; /* squat animation */
    if (dist2(player.position, bug.position) < 3.1) {
      bugHP--;
      showMsg("🦵 Squat-attack! HP baaki: " + bugHP);
      bug.position.x += (bug.position.x - player.position.x) * 0.35;
      bug.position.z += (bug.position.z - player.position.z) * 0.35;
      if (bugHP <= 0) {
        bug.visible = false;
        gameCoins += bugReward;
        showMsg(
          "🎉 " + (bugReward >= 80 ? "BOSS Mr. Deadline hara diya!" : "Bug hara diya!") + " +" + bugReward + " 🪙",
        );
        setObjective(2);
        refreshHud();
      }
    } else {
      showMsg("Bug ke qareeb ja kar F dabao!");
    }
  }

  /* ---------- minimap ---------- */
  const mapCtx = mapCanvas.getContext("2d");

  function drawMap(): void {
    const x = mapCtx;
    if (!x) return;
    x.fillStyle = "rgba(11,16,32,.9)";
    x.fillRect(0, 0, 140, 140);
    function mx(wx: number): number {
      return 70 + wx * 2.2;
    }
    function mz(wz: number): number {
      return 70 + wz * 2.2;
    }
    x.fillStyle = "#3f6212";
    x.fillRect(mx(-15), mz(9.5), 30 * 2.2, 9 * 2.2);
    x.fillStyle = "#8b5e34";
    x.fillRect(mx(-15), mz(-17), 30 * 2.2, 22 * 2.2);
    x.fillStyle = "#fbbf24";
    coinsArr.forEach((cn) => {
      if (!cn.taken) {
        x.beginPath();
        x.arc(mx(cn.m.position.x), mz(cn.m.position.z), 3, 0, 7);
        x.fill();
      }
    });
    if (bug.visible) {
      x.fillStyle = "#ef4444";
      x.beginPath();
      x.arc(mx(bug.position.x), mz(bug.position.z), 5, 0, 7);
      x.fill();
    }
    if (star.visible) {
      x.fillStyle = "#fde047";
      x.beginPath();
      x.arc(mx(star.position.x), mz(star.position.z), 5, 0, 7);
      x.fill();
    }
    x.fillStyle = "#22d3ee";
    x.beginPath();
    x.arc(mx(deskZone.position.x), mz(deskZone.position.z), 5, 0, 7);
    x.fill();
    x.fillStyle = "#ffffff";
    x.beginPath();
    x.arc(mx(player.position.x), mz(player.position.z), 4.5, 0, 7);
    x.fill();
    x.strokeStyle = "#22d3ee";
    x.beginPath();
    x.moveTo(mx(player.position.x), mz(player.position.z));
    x.lineTo(mx(player.position.x) + Math.sin(yaw) * 12, mz(player.position.z) + Math.cos(yaw) * 12);
    x.stroke();
  }

  /* ---------- update (ported from prototype v8) ---------- */
  function update(dt: number, t: number): void {
    const speed = keys.ShiftLeft || keys.ShiftRight ? 10.5 : 6;
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const moving = f !== 0 || s !== 0;
    if (moving) {
      const ang = Math.atan2(s, f) + yaw;
      const nx = player.position.x + Math.sin(ang) * speed * dt;
      const nz = player.position.z + Math.cos(ang) * speed * dt;
      if (!collide(nx, player.position.z)) player.position.x = nx;
      if (!collide(player.position.x, nz)) player.position.z = nz;
      player.rotation.y = ang;
      walkT += dt * (speed > 7 ? 13 : 9);
    }
    const sw = moving ? Math.sin(walkT) * 0.75 : Math.sin(t * 1.6) * 0.06;
    playerRig.armL.rotation.x = sw;
    playerRig.armR.rotation.x = -sw;
    playerRig.legL.rotation.x = -sw;
    playerRig.legR.rotation.x = sw;
    if (atkCd > 0.25) {
      player.scale.y = 0.72;
      playerRig.armL.rotation.x = -2.6;
      playerRig.armR.rotation.x = -2.6;
    } else {
      player.scale.y = 1;
    }
    if (keys.Space && grounded) {
      vy = 8.2;
      grounded = false;
    }
    if (!grounded) {
      player.position.y += vy * dt;
      vy -= 22 * dt;
      if (player.position.y <= 0) {
        player.position.y = 0;
        grounded = true;
        vy = 0;
      }
    }
    atkCd = Math.max(0, atkCd - dt);
    hurtCd = Math.max(0, hurtCd - dt);

    /* NPCs */
    npcs.forEach((n) => {
      const L = n.rig;
      if (n.seated) {
        L.armL.rotation.x = -1.1 + Math.sin(t * 9 + n.phase) * 0.35;
        L.armR.rotation.x = -1.1 + Math.cos(t * 9 + n.phase) * 0.35;
      } else {
        n.t += dt * 0.14;
        const wx = Math.sin(n.t) * 16;
        L.group.position.x = wx;
        L.group.rotation.y = Math.cos(n.t) > 0 ? Math.PI / 2 : -Math.PI / 2;
        const wsw = Math.sin(t * 8) * 0.6;
        L.armL.rotation.x = wsw;
        L.armR.rotation.x = -wsw;
        L.legL.rotation.x = -wsw;
        L.legR.rotation.x = wsw;
      }
    });

    /* coins */
    coinsArr.forEach((c) => {
      if (c.taken) return;
      c.m.rotation.z += dt * 3;
      c.m.position.y = 1.15 + Math.sin(t * 3 + c.m.position.x) * 0.15;
      if (dist2(player.position, c.m.position) < 1.25) {
        c.taken = true;
        c.m.visible = false;
        collected++;
        gameCoins += 10;
        showMsg("🪙 +10  (" + collected + "/5)");
        refreshHud();
        if (objective === 0 && collected >= 5) setObjective(1);
      }
    });

    /* Bug AI: chase when the player is near */
    if (bug.visible) {
      const bd = dist2(player.position, bug.position);
      bug.rotation.y = Math.atan2(
        player.position.x - bug.position.x,
        player.position.z - bug.position.z,
      );
      bug.position.y = Math.abs(Math.sin(t * 7)) * 0.14;
      if (bd < 13 && bd > 1.5) {
        const bs = bugSpeed * dt;
        bug.position.x += ((player.position.x - bug.position.x) / bd) * bs;
        bug.position.z += ((player.position.z - bug.position.z) / bd) * bs;
      }
      if (bd < 1.6 && hurtCd <= 0) {
        hurtCd = 1.4;
        hearts--;
        showMsg("💥 Bug ne kata! F se squat-attack karo");
        if (hearts <= 0) {
          hearts = maxHearts;
          gameCoins = Math.max(0, gameCoins - 20);
          player.position.set(0, 0, 5);
          showMsg("❤️ Hearts refill, -20 🪙");
        }
        refreshHud();
      }
    }

    /* Golden Star */
    if (star.visible) {
      star.rotation.y += dt * 1.4;
      star.position.y = 1.7 + Math.sin(t * 2) * 0.25;
      if (objective === 2 && dist2(player.position, star.position) < 1.8) {
        star.visible = false;
        gameCoins += 25;
        showMsg("🌟 Golden Star mila! +25 🪙");
        setObjective(3);
        refreshHud();
      }
    }

    /* back to the desk: mission complete */
    if (objective === 3 && dist2(player.position, deskZone.position) < 1.9) {
      objective = 4;
      gameCoins += 100;
      refreshHud();
      showMsg("🏆 MISSION COMPLETE! +100 🪙 — coins tumhare account mein add ho gaye");
      hooks.onComplete(gameCoins);
      resetTimer = window.setTimeout(() => {
        resetTimer = null;
        if (active) resetGame();
      }, 4200);
    }

    deskZoneMat.opacity = 0.4 + Math.sin(t * 4) * 0.2;

    if (msgT > 0) {
      msgT -= dt;
      if (msgT <= 0) hooks.onMsg("");
    }

    /* camera follow */
    const cx = player.position.x - Math.sin(yaw) * Math.cos(pitch) * dist;
    const cz = player.position.z - Math.cos(yaw) * Math.cos(pitch) * dist;
    const cy = player.position.y + Math.sin(pitch) * dist + 1.6;
    camera.position.set(cx, Math.max(cy, 1.2), cz);
    camera.lookAt(player.position.x, player.position.y + 1.7, player.position.z);

    drawMap();
  }

  /* ---------- render loop ---------- */
  let rafId = 0;
  let disposed = false;
  let active = false;
  let lastNow = 0;
  let elapsed = 0;

  function resize(): void {
    if (!renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame(now: number): void {
    rafId = 0;
    if (disposed || !active || document.hidden) return;
    const dt = Math.min(Math.max((now - lastNow) / 1000, 0), 0.05);
    lastNow = now;
    elapsed += dt;
    update(dt, elapsed);
    if (renderer) renderer.render(scene, camera);
    if (!disposed && active && !document.hidden) rafId = requestAnimationFrame(frame);
  }

  function start(): void {
    if (disposed) return;
    resetGame();
    active = true;
    showMsg("🎮 StickBreak Quest — Open World");
    resize();
    elapsed = 0;
    lastNow = performance.now();
    if (!rafId) rafId = requestAnimationFrame(frame);
  }

  function stop(): void {
    active = false;
    keys = {};
    dragging = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (resetTimer !== null) {
      window.clearTimeout(resetTimer);
      resetTimer = null;
    }
  }

  function onVisibility(): void {
    if (disposed || !active) return;
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (!rafId) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  /* orbit + zoom input */
  function onPointerDown(e: PointerEvent): void {
    if (!active) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  }
  function onPointerMove(e: PointerEvent): void {
    if (!dragging || !active) return;
    yaw -= (e.clientX - lastX) * 0.006;
    pitch = Math.max(0.08, Math.min(1.25, pitch + (e.clientY - lastY) * 0.005));
    lastX = e.clientX;
    lastY = e.clientY;
  }
  function onPointerUp(): void {
    dragging = false;
  }
  function onWheel(e: WheelEvent): void {
    if (!active) return;
    dist = Math.max(6, Math.min(18, dist + e.deltaY * 0.02));
    e.preventDefault();
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);

  function setKey(code: string, down: boolean): void {
    if (disposed) return;
    if (code === "KeyF" && down) attack();
    if (down) keys[code] = true;
    else keys[code] = false;
  }

  function debugState(): WorldDebugState {
    return {
      objective,
      gameCoins,
      hearts,
      maxHearts,
      collected,
      bugHP,
      bugSpeed,
      bugReward,
      bugScale: bug.scale.x,
      bugVisible: bug.visible,
      bugX: bug.position.x,
      bugZ: bug.position.z,
      starVisible: star.visible,
      playerX: player.position.x,
      playerY: player.position.y,
      playerZ: player.position.z,
      yaw,
      pitch,
      dist,
      keys: Object.keys(keys).filter((k) => keys[k]),
    };
  }

  function debugTeleport(x: number, z: number): void {
    player.position.set(x, 0, z);
    vy = 0;
    grounded = true;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    stop();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("resize", resize);
    canvas.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("wheel", onWheel);

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    const collectMaterial = (m: THREE.Material) => {
      materials.add(m);
      const withMap = m as THREE.Material & { map?: THREE.Texture | null };
      if (withMap.map) textures.add(withMap.map);
    };
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      const m = mesh.material;
      if (Array.isArray(m)) m.forEach(collectMaterial);
      else if (m) collectMaterial(m);
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((tex) => tex.dispose());
    renderer?.dispose();
  }

  return { start, stop, setKey, dispose, renderOk, debugState, debugTeleport };
}

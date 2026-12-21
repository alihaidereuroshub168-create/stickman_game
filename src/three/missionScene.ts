import * as THREE from "three";
import { buildRunnerStickman } from "./stickman";

/** Reps needed per movement to finish the mission (demo target; full version scales this up). */
export const REP_TARGET = 3;

export type ActionKind = "jump" | "duck" | "arm" | "roll";

export type MissionHooks = {
  onCoin: (total: number) => void;
  onHearts: (hearts: number) => void;
  onRep: (kind: ActionKind, count: number) => void;
  onComplete: (gameCoins: number) => void;
  /** Extra hook: fires when hearts hit zero, refill to 3 and the 20-coin penalty is applied. */
  onHeartsRefill?: (gameCoins: number) => void;
};

export type MissionController = {
  start: () => void;
  stop: () => void;
  doAction: (kind: ActionKind) => void;
  dispose: () => void;
  /** Advance the simulation by dt seconds (dev/test). */
  step?: (dtSeconds: number) => void;
  /** False when WebGL could not start; the mission logic still runs from buttons/keys. */
  renderOk: boolean;
};

type ObstacleType = "bug" | "deadline" | "coin";
type Obstacle = { type: ObstacleType; x: number; mesh: THREE.Group; hit: boolean };

const PLAYER_X = -3.4;
const SPAWN_X = 13.5;
const START_HEARTS = 3;
const COIN_REWARD = 10;
const HEARTS_PENALTY = 20;

export function buildMission(canvas: HTMLCanvasElement, hooks: MissionHooks): MissionController {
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
  scene.fog = new THREE.Fog(0x87c5eb, 18, 42);

  const camera = new THREE.PerspectiveCamera(46, 2.4, 0.1, 100);
  camera.position.set(1.6, 4.4, 10.5);
  camera.lookAt(0.4, 1.5, 0);

  const ambient = new THREE.AmbientLight(0xffffff, 0.8);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff2d9, 0.95);
  sun.position.set(5, 10, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -12;
  sun.shadow.camera.right = 12;
  sun.shadow.camera.top = 10;
  sun.shadow.camera.bottom = -6;
  scene.add(sun);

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
    seg = 14,
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c));
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  function signTex(lines: { t: string; big?: boolean }[], bg: string, fg: string): THREE.CanvasTexture {
    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = 256;
    const c = cv.getContext("2d")!;
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 256);
    c.strokeStyle = fg;
    c.lineWidth = 14;
    c.strokeRect(10, 10, 492, 236);
    c.fillStyle = fg;
    c.textAlign = "center";
    lines.forEach((ln, i) => {
      c.font = "bold " + (ln.big ? 92 : 52) + "px Segoe UI, Arial";
      c.fillText(ln.t, 256, lines.length === 1 ? 160 : 104 + i * 92);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /* ground: grass, road, dashes */
  const grass = box(70, 0.1, 26, 0x4ade80, 4, -0.08, -4);
  grass.castShadow = false;
  const road = box(70, 0.12, 4.6, 0x334155, 4, 0, 0);
  road.castShadow = false;
  box(70, 0.14, 0.22, 0xf8fafc, 4, 0.01, 2.05).castShadow = false;
  box(70, 0.14, 0.22, 0xf8fafc, 4, 0.01, -2.05).castShadow = false;
  const dashes: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) {
    const dsh = box(1.5, 0.15, 0.24, 0xfde047, -14 + i * 3.2, 0.02, 0);
    dsh.castShadow = false;
    dashes.push(dsh);
  }

  /* sun + clouds */
  const sunBall = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  sunBall.position.set(13, 8.5, -16);
  scene.add(sunBall);
  const clouds: THREE.Group[] = [];
  for (let ci = 0; ci < 6; ci++) {
    const cl = new THREE.Group();
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.85 - s * 0.16, 14, 10), mat(0xffffff));
      puff.position.set(s * 0.95 - 0.9, s === 1 ? 0.28 : 0, 0);
      cl.add(puff);
    }
    cl.position.set(-16 + ci * 6.5, 6.6 + (ci % 3) * 0.9, -13 - (ci % 2) * 3);
    scene.add(cl);
    clouds.push(cl);
  }

  /* buildings + trees + lamps (scroll & recycle) */
  const scenery: THREE.Object3D[] = [];
  const bCols = [0x93c5fd, 0xfca5a5, 0xfcd34d, 0xa7f3d0, 0xc4b5fd, 0xfda4af];
  for (let bi = 0; bi < 9; bi++) {
    const bh = 3.4 + (bi % 4) * 1.15;
    const bld = box(2.6, bh, 2.2, bCols[bi % 6], -18 + bi * 5.2, bh / 2, -7.6);
    bld.castShadow = false;
    for (let wy = 0; wy < Math.floor(bh / 0.95); wy++) {
      for (let wx = 0; wx < 3; wx++) {
        const win = box(
          0.42,
          0.55,
          0.06,
          (wx + wy + bi) % 3 ? 0xe0f2fe : 0xfef08a,
          -18 + bi * 5.2 - 0.75 + wx * 0.75,
          0.75 + wy * 0.95,
          -6.46,
        );
        win.castShadow = false;
        scenery.push(win);
      }
    }
    scenery.push(bld);
  }
  for (let ti = 0; ti < 8; ti++) {
    const tree = new THREE.Group();
    tree.position.set(-16 + ti * 5.6, 0, -4.1);
    scene.add(tree);
    cyl(0.13, 0.18, 1.15, 0x92400e, 0, 0.57, 0, tree, 10);
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 16, 12),
      mat(ti % 2 ? 0x22c55e : 0x16a34a),
    );
    crown.position.y = 1.85;
    crown.castShadow = true;
    tree.add(crown);
    const crown2 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), mat(0x4ade80));
    crown2.position.set(0.55, 2.35, 0.15);
    tree.add(crown2);
    scenery.push(tree);

    const lamp = new THREE.Group();
    lamp.position.set(-13.5 + ti * 5.6, 0, 3.1);
    scene.add(lamp);
    cyl(0.06, 0.08, 2.9, 0x475569, 0, 1.45, 0, lamp, 8);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff7cc }),
    );
    bulb.position.y = 3.0;
    lamp.add(bulb);
    scenery.push(lamp);
  }

  /* player stickman runs in place */
  const rig = buildRunnerStickman();
  rig.man.position.set(PLAYER_X, 0, 0);
  scene.add(rig.man);

  /* obstacle templates (cloned per spawn, shared geometry/materials, disposed with the scene) */
  const templates = new THREE.Group();
  templates.visible = false;
  scene.add(templates);

  function makeBug(): THREE.Group {
    const bug = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 14), mat(0xdc2626));
    body.scale.set(1.25, 0.78, 0.95);
    body.position.y = 0.48;
    body.castShadow = true;
    bug.add(body);
    const headB = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mat(0x1f2937));
    headB.position.set(-0.62, 0.5, 0);
    bug.add(headB);
    [-0.16, 0.16].forEach((z) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), mat(0xffffff));
      eye.position.set(-0.86, 0.62, z);
      bug.add(eye);
      const pup = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(0x111827));
      pup.position.set(-0.93, 0.62, z);
      bug.add(pup);
      const ant = cyl(0.025, 0.025, 0.55, 0x1f2937, -0.72, 0.95, z, bug, 6);
      ant.rotation.z = 0.6;
    });
    [
      [0.15, 0.25],
      [-0.25, -0.2],
      [0.35, -0.28],
      [-0.05, 0.34],
    ].forEach((p) => {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mat(0x1f2937));
      spot.position.set(p[0], 0.82, p[1]);
      spot.scale.y = 0.45;
      bug.add(spot);
    });
    for (let li = 0; li < 3; li++) {
      [-1, 1].forEach((sd) => {
        const leg = cyl(0.04, 0.04, 0.62, 0x1f2937, -0.35 + li * 0.36, 0.2, 0.48 * sd, bug, 6);
        leg.rotation.x = 0.85 * sd;
      });
    }
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.5),
      new THREE.MeshBasicMaterial({ map: signTex([{ t: "BUG", big: true }], "#7f1d1d", "#fecaca") }),
    );
    tag.position.set(0, 1.42, 0);
    bug.add(tag);
    return bug;
  }

  function makeDeadline(): THREE.Group {
    const gate = new THREE.Group();
    box(0.22, 3.1, 0.22, 0x9a3412, -0.95, 1.55, 0, gate);
    box(0.22, 3.1, 0.22, 0x9a3412, 0.95, 1.55, 0, gate);
    box(2.3, 1.15, 0.18, 0x7c2d12, 0, 2.55, 0, gate);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.14, 1.0),
      new THREE.MeshBasicMaterial({
        map: signTex([{ t: "⏰ DEADLINE" }, { t: "neeche se guzro ↓" }], "#7c2d12", "#fed7aa"),
      }),
    );
    sign.position.set(0, 2.55, 0.11);
    gate.add(sign);
    for (let i = 0; i < 5; i++) {
      box(0.34, 0.16, 0.2, i % 2 ? 0xf8fafc : 0x111827, -0.84 + i * 0.42, 1.9, 0, gate);
    }
    return gate;
  }

  function makeCoin(): THREE.Group {
    const coin = new THREE.Group();
    const disc = cyl(0.42, 0.42, 0.11, 0xfbbf24, 0, 2.35, 0, coin, 26);
    disc.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 10, 30), mat(0xb45309));
    rim.position.y = 2.35;
    coin.add(rim);
    const star = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), mat(0xfff7cc));
    star.position.set(0, 2.35, 0.09);
    star.scale.z = 0.4;
    coin.add(star);
    return coin;
  }

  const bugTpl = makeBug();
  const deadlineTpl = makeDeadline();
  const coinTpl = makeCoin();
  templates.add(bugTpl, deadlineTpl, coinTpl);

  /* game state (kept inside the controller; React only renders HUD/reps) */
  const reps: Record<ActionKind, number> = { jump: 0, duck: 0, arm: 0, roll: 0 };
  let playing = false;
  let gameCoins = 0;
  let hearts = START_HEARTS;
  let frame = 0;
  let invincible = 0;
  const player = { y: 0, vy: 0, duck: 0, arm: 0, roll: 0 };
  let obstacles: Obstacle[] = [];
  let spawnIn = 70 / 60;
  let completeTimer: number | null = null;

  function spawnObstacle(): void {
    const types: ObstacleType[] = ["bug", "deadline", "coin"];
    const type = types[Math.floor(Math.random() * types.length)];
    const tpl = type === "bug" ? bugTpl : type === "deadline" ? deadlineTpl : coinTpl;
    const mesh = tpl.clone();
    mesh.position.set(SPAWN_X, 0, 0);
    scene.add(mesh);
    obstacles.push({ type, x: SPAWN_X, mesh, hit: false });
  }

  function hurt(): void {
    if (invincible > 0) return;
    hearts--;
    invincible = 80 / 60;
    hooks.onHearts(hearts);
    if (hearts <= 0) {
      hearts = START_HEARTS;
      gameCoins = Math.max(0, gameCoins - HEARTS_PENALTY);
      hooks.onHearts(hearts);
      hooks.onCoin(gameCoins);
      hooks.onHeartsRefill?.(gameCoins);
    }
  }

  function completeMission(): void {
    completeTimer = null;
    if (disposed) return;
    playing = false;
    hooks.onComplete(gameCoins);
  }

  function updateGame(dtIn: number): void {
    // Accept either seconds or frames (frames converted via /60) so callers can drive either way.
    const dt = Math.min(0.05, Math.max(0, dtIn > 1 ? dtIn / 60 : dtIn));
    frame += dt;
    if (invincible > 0) invincible = Math.max(0, invincible - dt);
    if (player.y > 0 || player.vy > 0) {
      player.y += player.vy * dt;
      // Gravity is an acceleration: per-frame 0.032 × 60 × 60 = 115.2 units/s².
      player.vy -= 115.2 * dt;
      if (player.y <= 0) {
        player.y = 0;
        player.vy = 0;
      }
    }
    if (player.duck > 0) player.duck = Math.max(0, player.duck - dt);
    if (player.arm > 0) player.arm = Math.max(0, player.arm - dt);
    if (player.roll > 0) player.roll = Math.max(0, player.roll - dt);
    if (!playing) return;

    spawnIn -= dt;
    if (spawnIn <= 0) {
      spawnObstacle();
      spawnIn = (105 + Math.floor(Math.random() * 55)) / 60;
    }
    const speed = 9.3 * dt;
    obstacles = obstacles.filter((o) => {
      const prevX = o.x;
      o.x -= speed;
      o.mesh.position.x = o.x;
      if (o.x < -11) {
        scene.remove(o.mesh);
        return false;
      }
      // Normal pass window, plus the crossing frame so a slow frame cannot skip the player.
      const near = Math.abs(o.x - PLAYER_X) < 0.85 || (prevX > PLAYER_X && o.x <= PLAYER_X);
      if (near && !o.hit) {
        if (o.type === "bug" && player.y < 0.85) {
          o.hit = true;
          hurt();
        } else if (o.type === "deadline" && player.duck <= 0) {
          o.hit = true;
          hurt();
        } else if (o.type === "coin" && player.arm > 0) {
          o.hit = true;
          gameCoins += COIN_REWARD;
          hooks.onCoin(gameCoins);
          scene.remove(o.mesh);
          return false;
        }
      }
      return true;
    });
  }

  const t0 = performance.now();
  let lastNow = t0;
  let rafId = 0;
  let disposed = false;

  function resize(): void {
    if (!renderer) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    if (aspect < 1.1) {
      // Full screen on a tall phone screen: widen the view and shift it toward the runner
      // so the player stays in frame (desktop/landscape framing is unchanged).
      camera.fov = 70;
      camera.position.set(-0.8, 4.4, 10.5);
      camera.lookAt(-1.7, 1.5, 0);
    } else {
      camera.fov = 46;
      camera.position.set(1.6, 4.4, 10.5);
      camera.lookAt(0.4, 1.5, 0);
    }
    camera.updateProjectionMatrix();
  }

  function draw(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    updateGame(dt);

    const t = now / 1000;

    /* scrolling world */
    const speed = playing ? 9.3 * dt : 0.72 * dt;
    dashes.forEach((d) => {
      d.position.x -= speed;
      if (d.position.x < -16) d.position.x += 44.8;
    });
    scenery.forEach((s) => {
      s.position.x -= speed * 0.55;
      if (s.position.x < -21) s.position.x += 46.8;
    });
    clouds.forEach((cl) => {
      cl.position.x -= 0.48 * dt;
      if (cl.position.x < -20) cl.position.x += 42;
    });

    obstacles.forEach((o) => {
      if (o.type === "coin") {
        o.mesh.rotation.y += 4.2 * dt;
        o.mesh.position.y = Math.sin(t * 3.4) * 0.13;
      }
      if (o.type === "bug") {
        o.mesh.position.y = Math.abs(Math.sin(t * 11)) * 0.07;
        o.mesh.rotation.z = Math.sin(t * 11) * 0.05;
      }
    });

    /* player animation (ported from prototype v8, without freeze/rewind effects) */
    const man = rig.man;
    const hips = rig.hips;
    const blink = invincible > 0 && Math.floor(frame * 15) % 2 === 0;
    man.visible = !blink;
    man.position.y = player.y;
    const ducking = player.duck > 0;
    hips.position.y = ducking
      ? 1.02
      : 1.52 + (playing && player.y === 0 ? Math.abs(Math.sin(t * 10)) * 0.09 : Math.sin(t * 1.8) * 0.03);
    hips.rotation.z = ducking ? -0.62 : player.y > 0 ? -0.14 : -0.07;
    rig.head.rotation.z = ducking ? 0.4 : 0;
    const swing = playing ? Math.sin(t * 10) * 0.85 : Math.sin(t * 1.8) * 0.08;
    if (player.arm > 0) {
      rig.armL.sh.rotation.z = 2.75;
      rig.armR.sh.rotation.z = 2.95;
      rig.armL.el.rotation.z = rig.armR.el.rotation.z = -0.25;
    } else if (player.roll > 0) {
      rig.armL.sh.rotation.z = Math.sin(t * 13) * 2.4;
      rig.armR.sh.rotation.z = Math.sin(t * 13 + Math.PI) * 2.4;
      rig.armL.el.rotation.z = rig.armR.el.rotation.z = -0.4;
    } else if (ducking) {
      rig.armL.sh.rotation.z = 0.9;
      rig.armR.sh.rotation.z = 0.55;
      rig.armL.el.rotation.z = rig.armR.el.rotation.z = -0.5;
    } else {
      rig.armL.sh.rotation.z = swing * 0.75;
      rig.armR.sh.rotation.z = -swing * 0.75;
      rig.armL.el.rotation.z = rig.armR.el.rotation.z = -0.65;
    }
    if (player.y > 0) {
      rig.legL.hp.rotation.z = 0.75;
      rig.legL.kn.rotation.z = -1.05;
      rig.legR.hp.rotation.z = -0.45;
      rig.legR.kn.rotation.z = -0.35;
    } else if (ducking) {
      rig.legL.hp.rotation.z = 1.05;
      rig.legL.kn.rotation.z = -1.7;
      rig.legR.hp.rotation.z = -0.55;
      rig.legR.kn.rotation.z = -0.25;
    } else {
      rig.legL.hp.rotation.z = swing;
      rig.legL.kn.rotation.z = Math.max(0, -swing) * 0.9;
      rig.legR.hp.rotation.z = -swing;
      rig.legR.kn.rotation.z = Math.max(0, swing) * 0.9;
    }

    if (renderer) renderer.render(scene, camera);
  }

  function frameTick(now: number): void {
    rafId = 0;
    if (disposed || document.hidden) return;
    draw(now);
    if (!disposed && !document.hidden) rafId = requestAnimationFrame(frameTick);
  }

  function startLoop(): void {
    if (disposed || rafId) return;
    lastNow = performance.now();
    rafId = requestAnimationFrame(frameTick);
  }

  function onVisibility(): void {
    if (disposed) return;
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else {
      startLoop();
    }
  }
  document.addEventListener("visibilitychange", onVisibility);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();
  startLoop();

  function start(): void {
    if (disposed) return;
    if (completeTimer !== null) {
      window.clearTimeout(completeTimer);
      completeTimer = null;
    }
    reps.jump = reps.duck = reps.arm = reps.roll = 0;
    obstacles.forEach((o) => scene.remove(o.mesh));
    obstacles = [];
    gameCoins = 0;
    hearts = START_HEARTS;
    spawnIn = 65 / 60;
    invincible = 0;
    player.y = 0;
    player.vy = 0;
    player.duck = 0;
    player.arm = 0;
    player.roll = 0;
    lastNow = performance.now();
    playing = true;
    hooks.onCoin(gameCoins);
    hooks.onHearts(hearts);
  }

  function stop(): void {
    playing = false;
    if (completeTimer !== null) {
      window.clearTimeout(completeTimer);
      completeTimer = null;
    }
  }

  function doAction(kind: ActionKind): void {
    if (!playing || disposed) return;
    if (kind === "jump" && player.y === 0) {
      player.vy = 25.2;
      player.y = 0.01;
    }
    if (kind === "duck") player.duck = 38 / 60;
    if (kind === "arm") player.arm = 38 / 60;
    if (kind === "roll") player.roll = 38 / 60;
    if (reps[kind] < REP_TARGET) {
      reps[kind]++;
      hooks.onRep(kind, reps[kind]);
      if (
        reps.jump >= REP_TARGET &&
        reps.duck >= REP_TARGET &&
        reps.arm >= REP_TARGET &&
        reps.roll >= REP_TARGET &&
        completeTimer === null
      ) {
        completeTimer = window.setTimeout(completeMission, 500);
      }
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    if (completeTimer !== null) {
      window.clearTimeout(completeTimer);
      completeTimer = null;
    }
    document.removeEventListener("visibilitychange", onVisibility);
    resizeObserver.disconnect();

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

  function step(dtSeconds: number): void { updateGame(dtSeconds); }
  return { start, stop, doAction, dispose, step, renderOk };
}

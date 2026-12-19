import * as THREE from "three";
import type { Owned } from "../state/storage";
import { buildPlayerStickman, buildSeatedStickman, type PlayerRig } from "./stickman";
import {
  makeBoardTexture,
  makeFloorTexture,
  makeLogoTexture,
  makeScreenTexture,
  makeSkyTexture,
} from "./textures";

export type OfficeHooks = {
  getSlouch: () => number;
  isTyping: () => boolean;
  getLevel: () => number;
};

export type OfficeController = {
  celebrate: (ms?: number) => void;
  setOwned: (owned: Owned) => void;
  setSpin: (on: boolean) => void;
  dispose: () => void;
};

export function buildOffice(canvas: HTMLCanvasElement, hooks: OfficeHooks): OfficeController {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap was removed from Three.js r187; PCFShadowMap is the supported soft-shadow path.
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e1430);

  const camera = new THREE.PerspectiveCamera(44, 2, 0.1, 100);

  const ambient = new THREE.AmbientLight(0xffffff, 0.72);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xfff2d9, 0.95);
  sun.position.set(6, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -9;
  sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 9;
  sun.shadow.camera.bottom = -9;
  scene.add(sun);

  const fill = new THREE.PointLight(0xbfd9ff, 0.45, 30);
  fill.position.set(-5, 5, 5);
  scene.add(fill);

  const room = new THREE.Group();
  scene.add(room);

  function mat(color: number): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({ color });
  }

  function box(
    w: number,
    h: number,
    d: number,
    color: number,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = room,
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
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
    color: number,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = room,
    seg = 16,
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function planeTex(
    w: number,
    h: number,
    tex: THREE.Texture,
    x: number,
    y: number,
    z: number,
    ry: number,
    parent: THREE.Object3D = room,
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    parent.add(m);
    return m;
  }

  /* floor with wood planks */
  const floorTex = makeFloorTexture();
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(2, 2);
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(14.6, 0.2, 10.4),
    new THREE.MeshLambertMaterial({ map: floorTex }),
  );
  floor.position.y = -0.1;
  floor.receiveShadow = true;
  room.add(floor);
  const rug = cyl(2.5, 2.5, 0.05, 0x1e3a5f, 0.4, 0.03, 0.9, room, 36);
  rug.castShadow = false;
  const rugRing = cyl(2.05, 2.05, 0.06, 0x2563eb, 0.4, 0.035, 0.9, room, 36);
  rugRing.castShadow = false;

  /* walls */
  box(14.6, 5.2, 0.25, 0xe8ecf5, 0, 2.6, -5.05);
  box(0.25, 5.2, 10.4, 0xdde4f2, -7.2, 2.6, 0);
  box(14.6, 0.5, 0.3, 0x2563eb, 0, 0.25, -4.9); // skirting stripe
  box(0.3, 0.5, 10.4, 0x2563eb, -7.05, 0.25, 0);

  /* big windows with fixed afternoon city view on back wall */
  const skyTex = makeSkyTexture(1);
  [-4.4, 0, 4.4].forEach((wx) => {
    box(3.7, 2.9, 0.12, 0x334155, wx, 3.15, -4.9);
    planeTex(3.45, 2.65, skyTex, wx, 3.15, -4.82, 0);
    box(0.09, 2.65, 0.06, 0x334155, wx, 3.15, -4.8);
    box(3.45, 0.09, 0.06, 0x334155, wx, 3.15, -4.8);
    box(3.9, 0.14, 0.34, 0xf1f5f9, wx, 1.62, -4.78); // sill
  });

  /* logo sign above windows */
  planeTex(5.6, 0.82, makeLogoTexture(), 0, 4.85, -4.88, 0);

  /* whiteboard on left wall */
  box(0.1, 2.0, 3.1, 0x94a3b8, -7.02, 3.0, -1.4);
  planeTex(2.9, 1.85, makeBoardTexture(), -6.95, 3.0, -1.4, Math.PI / 2);

  /* wall clock */
  const clock = cyl(0.42, 0.42, 0.09, 0xffffff, 6.35, 4.15, -4.88, room, 28);
  clock.rotation.x = Math.PI / 2;
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 10, 32), mat(0x1e293b));
  clockRim.position.set(6.35, 4.15, -4.85);
  room.add(clockRim);
  const hand1 = box(0.05, 0.3, 0.03, 0x1e293b, 6.35, 4.27, -4.82);
  hand1.rotation.z = -0.7;
  const hand2 = box(0.04, 0.38, 0.03, 0xdc2626, 6.46, 4.08, -4.82);
  hand2.rotation.z = 1.9;

  /* ceiling lights */
  [-4.2, 0, 4.2].forEach((lx) => {
    box(0.08, 0.7, 0.08, 0x475569, lx, 5.35, -1.6);
    cyl(0.16, 0.5, 0.42, 0x1e293b, lx, 4.85, -1.6, room, 20);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff7cc }),
    );
    bulb.position.set(lx, 4.62, -1.6);
    room.add(bulb);
  });

  /* code screens */
  const codeTexA = makeScreenTexture("main.dart", "#22d3ee");
  const codeTexB = makeScreenTexture("quest.js", "#fb7185");
  const codeTexC = makeScreenTexture("api.cs", "#34d399");

  function makeChair(
    x: number,
    z: number,
    color: number,
    parent: THREE.Object3D = room,
  ): THREE.Group {
    const ch = new THREE.Group();
    ch.position.set(x, 0, z);
    parent.add(ch);
    box(0.82, 0.13, 0.78, color, 0, 0.74, 0, ch);
    const back = box(0.82, 1.05, 0.13, color, 0, 1.42, 0.4, ch);
    back.rotation.x = 0.1;
    box(0.11, 0.7, 0.11, 0x334155, 0, 0.37, 0, ch);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const foot = box(0.42, 0.07, 0.1, 0x334155, Math.cos(a) * 0.26, 0.06, Math.sin(a) * 0.26, ch);
      foot.rotation.y = -a;
    }
    box(0.1, 0.34, 0.55, 0x334155, -0.5, 0.98, 0, ch);
    box(0.1, 0.34, 0.55, 0x334155, 0.5, 0.98, 0, ch);
    return ch;
  }

  function makeDesk(x: number, z: number, tex: THREE.Texture, dual: boolean): THREE.Group {
    const dk = new THREE.Group();
    dk.position.set(x, 0, z);
    room.add(dk);
    box(2.5, 0.12, 1.15, 0xb08968, 0, 1.06, 0, dk);
    box(2.5, 0.06, 1.15, 0x8a6a4f, 0, 0.98, 0, dk);
    [
      [-1.15, -0.45],
      [1.15, -0.45],
      [-1.15, 0.45],
      [1.15, 0.45],
    ].forEach((p) => {
      box(0.1, 1.0, 0.1, 0x475569, p[0], 0.5, p[1], dk);
    });
    function monitor(mx: number, ry: number, t: THREE.Texture) {
      const mg = new THREE.Group();
      mg.position.set(mx, 1.12, -0.28);
      mg.rotation.y = ry;
      dk.add(mg);
      box(0.34, 0.05, 0.26, 0x1e293b, 0, 0.03, 0, mg);
      box(0.09, 0.42, 0.07, 0x1e293b, 0, 0.26, -0.05, mg);
      box(1.18, 0.74, 0.06, 0x111827, 0, 0.72, 0, mg);
      planeTex(1.08, 0.64, t, 0, 0.72, 0.04, 0, mg);
    }
    if (dual) {
      monitor(-0.58, 0.22, tex);
      monitor(0.58, -0.22, codeTexB);
    } else {
      monitor(0, 0, tex);
    }
    box(0.95, 0.05, 0.36, 0x1f2937, 0, 1.15, 0.28, dk); // keyboard
    box(0.16, 0.04, 0.24, 0x374151, 0.72, 1.15, 0.28, dk); // mouse pad
    cyl(0.09, 0.075, 0.2, 0xdc2626, -0.95, 1.22, 0.3, dk, 14); // mug
    box(0.42, 0.04, 0.56, 0xf8fafc, 0.95, 1.14, -0.05, dk); // notebook
    box(0.42, 0.05, 0.1, 0x2563eb, 0.95, 1.15, -0.28, dk);
    return dk;
  }

  /* back row: team desks */
  const teamArms: { l: THREE.Group; r: THREE.Group; phase: number }[] = [];
  const teamData = [
    { x: -4.5, tex: codeTexA, shirt: 0x8b5cf6, cap: 0x22d3ee },
    { x: -1.5, tex: codeTexC, shirt: 0x059669, cap: 0xfbbf24 },
    { x: 1.5, tex: codeTexB, shirt: 0xdb2777, cap: 0x34d399 },
    { x: 4.5, tex: codeTexA, shirt: 0x2563eb, cap: 0xfb7185 },
  ];
  const chairColors = [0x334155, 0x7c3aed, 0x0f766e, 0x9d174d];
  teamData.forEach((m, i) => {
    makeDesk(m.x, -3.55, m.tex, false);
    makeChair(m.x, -2.55, chairColors[i]);
    const seated = buildSeatedStickman(m.shirt, m.cap);
    seated.group.position.set(m.x, 0, -2.62);
    room.add(seated.group);
    teamArms.push({ l: seated.armL, r: seated.armR, phase: i * 1.7 });
  });

  /* main desk front centre */
  makeDesk(0.4, -1.55, codeTexA, true);
  /* desk lamp */
  cyl(0.16, 0.2, 0.07, 0x1e293b, -0.75, 1.16, -1.95, room, 14);
  const lampArm = cyl(0.035, 0.035, 0.85, 0x1e293b, -0.62, 1.55, -1.95, room, 8);
  lampArm.rotation.z = -0.5;
  const lampShade = cyl(0.09, 0.24, 0.3, 0xf59e0b, -0.38, 1.92, -1.95, room, 16);
  lampShade.rotation.z = 0.7;

  /* sofa + coffee table (right) */
  const sofa = new THREE.Group();
  sofa.position.set(5.6, 0, 1.4);
  sofa.rotation.y = -Math.PI / 2;
  room.add(sofa);
  box(2.9, 0.55, 1.15, 0x155e75, 0, 0.45, 0, sofa);
  box(2.9, 0.95, 0.32, 0x164e63, 0, 1.0, -0.45, sofa);
  box(0.36, 0.75, 1.15, 0x164e63, -1.45, 0.72, 0, sofa);
  box(0.36, 0.75, 1.15, 0x164e63, 1.45, 0.72, 0, sofa);
  box(0.72, 0.5, 0.18, 0xfbbf24, -0.7, 0.92, -0.28, sofa);
  box(0.72, 0.5, 0.18, 0xfb7185, 0.7, 0.92, -0.28, sofa);
  box(1.5, 0.09, 0.8, 0x8a6a4f, 5.6, 0.42, 3.0);
  [
    [-0.65, -0.3],
    [0.65, -0.3],
    [-0.65, 0.3],
    [0.65, 0.3],
  ].forEach((p) => {
    box(0.08, 0.42, 0.08, 0x475569, 5.6 + p[0], 0.21, 3.0 + p[1]);
  });
  cyl(0.09, 0.075, 0.2, 0x2563eb, 5.3, 0.57, 3.0, room, 14);

  /* water cooler (left) */
  const cooler = new THREE.Group();
  cooler.position.set(-6.3, 0, 2.6);
  room.add(cooler);
  box(0.75, 1.5, 0.75, 0xe2e8f0, 0, 0.75, 0, cooler);
  box(0.6, 0.4, 0.1, 0x94a3b8, 0, 1.05, 0.36, cooler);
  const bottle = cyl(0.3, 0.34, 0.85, 0x7dd3fc, 0, 1.95, 0, cooler, 18);
  const bottleMat = bottle.material as THREE.MeshLambertMaterial;
  bottleMat.transparent = true;
  bottleMat.opacity = 0.75;
  cyl(0.07, 0.07, 0.16, 0xdc2626, -0.16, 0.98, 0.42, cooler, 10);
  cyl(0.07, 0.07, 0.16, 0x2563eb, 0.16, 0.98, 0.42, cooler, 10);

  /* bookshelf (right back) */
  const shelfUnit = new THREE.Group();
  shelfUnit.position.set(6.55, 0, -3.4);
  room.add(shelfUnit);
  box(0.14, 3.0, 1.1, 0x8a6a4f, -0.55, 1.5, 0, shelfUnit);
  box(0.14, 3.0, 1.1, 0x8a6a4f, 0.55, 1.5, 0, shelfUnit);
  [0.25, 1.15, 2.05, 2.95].forEach((sy) => {
    box(1.25, 0.1, 1.1, 0xa3805e, 0, sy, 0, shelfUnit);
  });
  const bookCols = [0xdc2626, 0x2563eb, 0x059669, 0xf59e0b, 0x8b5cf6, 0xdb2777, 0x0891b2];
  [0.3, 1.2, 2.1].forEach((sy, row) => {
    let bx = -0.42;
    for (let i = 0; i < 6; i++) {
      const bw = 0.11 + ((i + row) % 3) * 0.035;
      box(bw, 0.62, 0.7, bookCols[(i + row * 2) % bookCols.length], bx + bw / 2, sy + 0.36, 0, shelfUnit);
      bx += bw + 0.035;
    }
  });

  /* plants */
  function makePlant(x: number, z: number, scale: number): THREE.Group {
    const pl = new THREE.Group();
    pl.position.set(x, 0, z);
    pl.scale.set(scale, scale, scale);
    room.add(pl);
    cyl(0.36, 0.27, 0.6, 0xb45309, 0, 0.3, 0, pl, 14);
    cyl(0.05, 0.07, 0.8, 0x166534, 0, 0.95, 0, pl, 8);
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 1.25, 8),
        mat(i % 2 ? 0x22c55e : 0x16a34a),
      );
      leaf.position.set(Math.cos(i * 0.9) * 0.26, 1.55, Math.sin(i * 0.9) * 0.26);
      leaf.rotation.z = Math.cos(i * 0.9) * 0.55;
      leaf.rotation.x = Math.sin(i * 0.9) * 0.55;
      leaf.castShadow = true;
      pl.add(leaf);
    }
    return pl;
  }
  makePlant(-6.4, -4.2, 1.15);
  makePlant(6.5, 4.3, 0.95);

  /* upgrades (hidden until bought) */
  const plant = makePlant(-3.6, 0.6, 1.0);

  const ergo = makeChair(0.4, -0.5, 0xa78bfa);
  const plainChair = makeChair(0.4, -0.5, 0x334155);

  const trophyShelf = new THREE.Group();
  trophyShelf.position.set(-6.85, 0, 0.9);
  trophyShelf.rotation.y = Math.PI / 2;
  room.add(trophyShelf);
  box(1.9, 0.1, 0.42, 0x8b5e34, 0, 2.0, 0, trophyShelf);
  box(1.9, 0.1, 0.42, 0x8b5e34, 0, 2.85, 0, trophyShelf);
  [-0.6, 0, 0.6].forEach((x, idx) => {
    cyl(0.19, 0.12, 0.38, 0xfbbf24, x, idx === 1 ? 3.1 : 2.25, 0, trophyShelf, 14);
    cyl(0.05, 0.05, 0.16, 0xb45309, x, idx === 1 ? 2.86 : 2.01, 0, trophyShelf, 8);
  });

  const coffee = new THREE.Group();
  coffee.position.set(6.6, 0, -3.4);
  room.add(coffee);
  box(1.1, 1.5, 0.9, 0x374151, 0, 0.75, 0, coffee);
  box(0.8, 0.55, 0.12, 0x111827, 0, 1.15, 0.48, coffee);
  cyl(0.16, 0.13, 0.3, 0xffffff, 0, 0.55, 0.55, coffee, 12);
  const coffeeLight = new THREE.PointLight(0xf59e0b, 0.55, 4);
  coffeeLight.position.set(0, 1.9, 0.6);
  coffee.add(coffeeLight);

  /* main player stickman */
  const rig: PlayerRig = buildPlayerStickman();
  rig.man.position.set(0.4, 0, -0.5);
  room.add(rig.man);

  function setOwned(owned: Owned): void {
    plant.visible = !!owned.plant;
    ergo.visible = !!owned.chair;
    plainChair.visible = !owned.chair;
    trophyShelf.visible = !!owned.trophy;
    coffee.visible = !!owned.coffee;
  }
  setOwned({});

  /* render loop */
  const t0 = performance.now();
  let lastNow = t0;
  let roomAngle = 0.6;
  let spin = false;
  let celebrateUntil = 0;
  let rafId = 0;
  let disposed = false;

  function resize(): void {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function draw(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    const t = (now - t0) / 1000;

    if (spin) roomAngle += 0.48 * dt;
    camera.position.set(Math.sin(roomAngle) * 11.8, 6.4, Math.cos(roomAngle) * 11.8);
    camera.lookAt(0, 1.35, -0.9);

    const slouch = hooks.getSlouch();
    const celebrating = now < celebrateUntil;
    const bounce = celebrating ? Math.abs(Math.sin(t * 7)) * 0.35 : Math.sin(t * 1.6) * 0.03;
    rig.man.position.y = bounce;
    rig.hips.rotation.x = slouch * 0.55; // jhukna
    rig.neck.rotation.x = slouch * 0.4;

    if (celebrating) {
      rig.hips.position.y = 1.55;
      rig.armL.sh.rotation.set(0, 0, 2.6 + Math.sin(t * 9) * 0.35);
      rig.armR.sh.rotation.set(0, 0, -2.6 - Math.cos(t * 9) * 0.35);
      rig.armL.el.rotation.x = rig.armR.el.rotation.x = -0.3;
      rig.legL.hp.rotation.x = Math.sin(t * 7) * 0.5;
      rig.legR.hp.rotation.x = -Math.sin(t * 7) * 0.5;
    } else if (hooks.isTyping()) {
      const type = Math.sin(t * 11) * 0.16; // typing
      rig.armL.sh.rotation.set(1.12 + type, 0, 0.3);
      rig.armR.sh.rotation.set(1.12 - type, 0, -0.3);
      rig.armL.el.rotation.x = rig.armR.el.rotation.x = 0.45;
      rig.legL.hp.rotation.x = rig.legR.hp.rotation.x = -1.35; // baithe hue
      rig.legL.kn.rotation.x = rig.legR.kn.rotation.x = 1.35;
      rig.hips.position.y = 0.92;
    } else {
      rig.armL.sh.rotation.set(Math.sin(t * 1.6) * 0.12, 0, 0.28);
      rig.armR.sh.rotation.set(-Math.sin(t * 1.6) * 0.12, 0, -0.28);
      rig.armL.el.rotation.x = rig.armR.el.rotation.x = -0.25;
      rig.legL.hp.rotation.x = rig.legR.hp.rotation.x = 0;
      rig.legL.kn.rotation.x = rig.legR.kn.rotation.x = 0;
      rig.hips.position.y = 1.55;
    }

    const level = hooks.getLevel();
    rig.capMat.color.set(level >= 7 ? 0xfbbf24 : 0xfb7185);
    rig.shirtMat.color.set(level >= 10 ? 0xf59e0b : 0x22d3ee);

    teamArms.forEach((a) => {
      a.l.rotation.x = 1.05 + Math.sin(t * 10 + a.phase) * 0.14;
      a.r.rotation.x = 1.05 - Math.sin(t * 10 + a.phase) * 0.14;
    });

    renderer.render(scene, camera);
  }

  function frame(now: number): void {
    rafId = 0;
    if (disposed || document.hidden) return;
    draw(now);
    if (!disposed && !document.hidden) rafId = requestAnimationFrame(frame);
  }

  function start(): void {
    if (disposed || rafId) return;
    rafId = requestAnimationFrame(frame);
  }

  function onVisibility(): void {
    if (disposed) return;
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else {
      start();
    }
  }
  document.addEventListener("visibilitychange", onVisibility);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();
  start();

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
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
    textures.forEach((t) => t.dispose());
    renderer.dispose();
  }

  return {
    celebrate(ms = 3000) {
      celebrateUntil = performance.now() + ms;
    },
    setOwned,
    setSpin(on: boolean) {
      spin = on;
    },
    dispose,
  };
}

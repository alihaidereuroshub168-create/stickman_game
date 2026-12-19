import * as THREE from "three";

export type ArmRig = { sh: THREE.Group; el: THREE.Group };
export type LegRig = { hp: THREE.Group; kn: THREE.Group };

export type PlayerRig = {
  man: THREE.Group;
  hips: THREE.Group;
  neck: THREE.Group;
  armL: ArmRig;
  armR: ArmRig;
  legL: LegRig;
  legR: LegRig;
  capMat: THREE.MeshLambertMaterial;
  shirtMat: THREE.MeshLambertMaterial;
};

export type RunnerRig = {
  man: THREE.Group;
  hips: THREE.Group;
  head: THREE.Group;
  armL: ArmRig;
  armR: ArmRig;
  legL: LegRig;
  legR: LegRig;
};

export type SeatedRig = {
  group: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
};

export type WalkerRig = {
  group: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shirtMat: THREE.MeshLambertMaterial;
  capMat: THREE.MeshLambertMaterial | null;
};

function mat(color: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color });
}

function limb(material: THREE.Material, len: number, r: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), material);
  mesh.geometry.translate(0, -len / 2, 0);
  return mesh;
}

/** Standing player stickman. Position is set by the caller. */
export function buildPlayerStickman(): PlayerRig {
  const skin = mat(0xf8fafc);
  const shirtMat = mat(0x22d3ee);
  const capMat = mat(0xfb7185);

  const man = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 1.55;
  man.add(hips);

  const torso = limb(shirtMat, 0.95, 0.14);
  torso.rotation.x = Math.PI;
  hips.add(torso);

  const neck = new THREE.Group();
  neck.position.y = 0.95;
  hips.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), skin);
  head.position.y = 0.38;
  head.castShadow = true;
  neck.add(head);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.2),
    capMat,
  );
  cap.position.y = 0.42;
  neck.add(cap);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.3), mat(0xfb7185));
  brim.position.set(0, 0.52, -0.36);
  neck.add(brim);

  function arm(side: number): ArmRig {
    const sh = new THREE.Group();
    sh.position.set(0.2 * side, 0.82, 0);
    hips.add(sh);
    sh.add(limb(skin, 0.62, 0.085));
    const el = new THREE.Group();
    el.position.y = -0.62;
    sh.add(el);
    el.add(limb(skin, 0.55, 0.075));
    return { sh, el };
  }

  function leg(side: number): LegRig {
    const hp = new THREE.Group();
    hp.position.set(0.16 * side, 0, 0);
    hips.add(hp);
    hp.add(limb(mat(0x334155), 0.78, 0.1));
    const kn = new THREE.Group();
    kn.position.y = -0.78;
    hp.add(kn);
    kn.add(limb(mat(0x334155), 0.75, 0.09));
    return { hp, kn };
  }

  return {
    man,
    hips,
    neck,
    armL: arm(-1),
    armR: arm(1),
    legL: leg(-1),
    legR: leg(1),
    capMat,
    shirtMat,
  };
}

/**
 * Mission runner stickman: limbs sit on the z sides so rotation.z swings them forwards/back,
 * matching the prototype v8 break mission rig. Position is set by the caller.
 */
export function buildRunnerStickman(): RunnerRig {
  const skin = mat(0xf8fafc);
  const shirtMat = mat(0x22d3ee);
  const capMat = mat(0xfb7185);
  const legMat = mat(0x1e3a8a);

  const man = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 1.52;
  man.add(hips);

  const torso = limb(shirtMat, 0.92, 0.15);
  torso.rotation.x = Math.PI;
  hips.add(torso);

  const head = new THREE.Group();
  head.position.y = 0.92;
  hips.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), skin);
  skull.position.y = 0.38;
  skull.castShadow = true;
  head.add(skull);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.2),
    capMat,
  );
  cap.position.y = 0.43;
  head.add(cap);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.32), mat(0xfb7185));
  brim.position.set(0.34, 0.52, 0);
  head.add(brim);

  function arm(side: number): ArmRig {
    const sh = new THREE.Group();
    sh.position.set(0, 0.8, 0.21 * side);
    hips.add(sh);
    sh.add(limb(skin, 0.6, 0.085));
    const el = new THREE.Group();
    el.position.y = -0.6;
    sh.add(el);
    el.add(limb(skin, 0.52, 0.075));
    return { sh, el };
  }

  function leg(side: number): LegRig {
    const hp = new THREE.Group();
    hp.position.set(0, 0, 0.17 * side);
    hips.add(hp);
    hp.add(limb(legMat, 0.76, 0.105));
    const kn = new THREE.Group();
    kn.position.y = -0.76;
    hp.add(kn);
    kn.add(limb(legMat, 0.74, 0.09));
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.17), mat(0xdc2626));
    shoe.position.set(0.09, -0.76, 0);
    shoe.castShadow = true;
    kn.add(shoe);
    return { hp, kn };
  }

  return {
    man,
    hips,
    head,
    armL: arm(1),
    armR: arm(-1),
    legL: leg(1),
    legR: leg(-1),
  };
}

/**
 * Open World stickman (prototype v8 world rig): limbs hang on the x sides so rotation.x swings
 * them forwards/back. Position and rotation.y are set by the caller.
 */
export function buildWalkerStickman(shirtColor: number, capColor?: number): WalkerRig {
  const skinMat = mat(0xf2c79b);
  const shirtMat = mat(shirtColor);
  const legMat = mat(0x334155);
  const group = new THREE.Group();

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), skinMat);
  head.position.y = 2.05;
  head.castShadow = true;
  group.add(head);

  let capMat: THREE.MeshLambertMaterial | null = null;
  if (capColor) {
    capMat = mat(capColor);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.37, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      capMat,
    );
    cap.position.y = 2.14;
    group.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.4), capMat);
    brim.position.set(0, 2.16, 0.42);
    brim.castShadow = true;
    group.add(brim);
  }

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.95, 10), shirtMat);
  torso.position.y = 1.35;
  torso.castShadow = true;
  group.add(torso);

  function hang(x: number, y: number, z: number, len: number, material: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 8), material);
    m.position.y = -len / 2;
    m.castShadow = true;
    g.add(m);
    group.add(g);
    return g;
  }

  return {
    group,
    armL: hang(-0.3, 1.72, 0, 0.85, shirtMat),
    armR: hang(0.3, 1.72, 0, 0.85, shirtMat),
    legL: hang(-0.16, 0.92, 0, 0.9, legMat),
    legR: hang(0.16, 0.92, 0, 0.9, legMat),
    shirtMat,
    capMat,
  };
}

/** Seated team member typing at a desk. Position is set by the caller. */
export function buildSeatedStickman(shirtColor: number, capColor: number): SeatedRig {
  const skinM = mat(0xf8fafc);
  const group = new THREE.Group();

  const hipsG = new THREE.Group();
  hipsG.position.y = 0.86;
  group.add(hipsG);

  const torso = limb(mat(shirtColor), 0.92, 0.14);
  torso.rotation.x = Math.PI;
  hipsG.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), skinM);
  head.position.y = 1.28;
  head.castShadow = true;
  hipsG.add(head);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.2),
    mat(capColor),
  );
  cap.position.y = 1.33;
  hipsG.add(cap);

  function armS(side: number): THREE.Group {
    const sh = new THREE.Group();
    sh.position.set(0.2 * side, 0.78, 0);
    hipsG.add(sh);
    sh.add(limb(skinM, 0.58, 0.08));
    const el = new THREE.Group();
    el.position.y = -0.58;
    sh.add(el);
    el.add(limb(skinM, 0.5, 0.07));
    sh.rotation.set(1.05, 0, 0.3 * side);
    el.rotation.x = 0.5;
    return sh;
  }

  const armL = armS(-1);
  const armR = armS(1);

  [-1, 1].forEach((side) => {
    const hp = new THREE.Group();
    hp.position.set(0.16 * side, 0, 0);
    hipsG.add(hp);
    const thigh = limb(mat(0x334155), 0.72, 0.1);
    thigh.rotation.x = Math.PI / 2.15;
    hp.add(thigh);
    const shin = limb(mat(0x334155), 0.8, 0.09);
    shin.position.set(0, -0.06, 0.68);
    hp.add(shin);
  });

  return { group, armL, armR };
}

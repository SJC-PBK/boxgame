import * as THREE from '../vendor/three/three.module.min.js';

function createZombieMesh(m) {
  const zt = m.zombieTheme || { skin: '#4ade80', shirt: '#0284c7', pants: '#312e81' };
  const group = new THREE.Group();
  const skinMat  = new THREE.MeshLambertMaterial({ color: zt.skin });
  const shirtMat = new THREE.MeshLambertMaterial({ color: zt.shirt });
  const pantsMat = new THREE.MeshLambertMaterial({ color: zt.pants });
  const eyeMat   = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  const glowMat  = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  // Legs
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.22), pantsMat);
    leg.position.set(side * 0.14, 0.31, 0);
    group.add(leg);
    legs.push(leg);
  }
  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.28), shirtMat);
  torso.position.set(0, 0.94, 0);
  group.add(torso);

  // Cute Blocky Zombie Head (front is -Z)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.50, 0.50), skinMat);
  head.position.set(0, 1.51, 0);
  group.add(head);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.03), eyeMat);
    eye.position.set(side * 0.12, 1.54, -0.255);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.04), glowMat);
    pupil.position.set(side * 0.12, 1.54, -0.26);
    group.add(eye, pupil);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.03), eyeMat);
  mouth.position.set(0, 1.38, -0.255);
  group.add(mouth);

  // Classic Zombie Outstretched Arms pointing forward (-Z)!
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.58), skinMat);
    arm.position.set(side * 0.36, 1.12, -0.24);
    group.add(arm);
    arms.push(arm);
  }

  // 5-pip HP bar
  const hpGroup = new THREE.Group();
  hpGroup.position.set(0, 2.02, 0);
  const hpPips = [];
  const pipMatOn = new THREE.MeshBasicMaterial({ color: '#4ade80' });
  const pipMatOff = new THREE.MeshBasicMaterial({ color: '#334155' });
  for (let i = 0; i < 5; i++) {
    const pip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.04), pipMatOn);
    pip.position.set((i - 2) * 0.15, 0, 0);
    hpGroup.add(pip);
    hpPips.push(pip);
  }
  hpGroup.visible = false;
  group.add(hpGroup);

  return { group, bodyMat: skinMat, baseColor: new THREE.Color(zt.skin), arms, legs, hpGroup, hpPips, pipMatOn, pipMatOff, isZombie: true };
}

function createMonsterMesh(m) {
  if (m.skin === 'zombie') return createZombieMesh(m);
  const d = m.design || {};
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: d.bodyColor || '#a78bfa' });
  const accentMat = new THREE.MeshLambertMaterial({ color: d.accentColor || '#fef08a' });
  const cheekMat = new THREE.MeshLambertMaterial({ color: d.cheekColor || '#fda4af' });
  const eyeWhiteMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const eyeDarkMat = new THREE.MeshLambertMaterial({ color: '#0f172a' });

  let bw = 0.72, bh = 0.72, bd = 0.72, legH = 0.24;
  if (d.bodyShape === 'chubby') { bw = 0.88; bh = 0.66; bd = 0.84; legH = 0.2; }
  else if (d.bodyShape === 'tall') { bw = 0.62; bh = 0.96; bd = 0.62; legH = 0.28; }
  else if (d.bodyShape === 'slime') { bw = 0.84; bh = 0.62; bd = 0.84; legH = 0.04; }

  const body = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bodyMat);
  body.position.set(0, legH + bh * 0.5, 0);
  group.add(body);

  // Cute belly patch on front (-Z faces forward!)
  const belly = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.56, bh * 0.42, 0.03), accentMat);
  belly.position.set(0, legH + bh * 0.36, -bd * 0.5 - 0.01);
  group.add(belly);

  // Cute Eyes (front is -Z)
  const faceY = legH + bh * 0.68;
  const faceZ = -bd * 0.5 - 0.015;
  if (d.eyeStyle === 'cyclops') {
    const ew = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.03), eyeWhiteMat);
    ew.position.set(0, faceY, faceZ);
    const ep = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.04), eyeDarkMat);
    ep.position.set(0, faceY, faceZ - 0.01);
    group.add(ew, ep);
  } else {
    const eyeH = d.eyeStyle === 'sleepy' ? 0.05 : 0.13;
    const eyeW = d.eyeStyle === 'big' ? 0.14 : 0.11;
    const ex = bw * 0.24;
    for (const side of [-1, 1]) {
      const h = (d.eyeStyle === 'wink' && side === 1) ? 0.04 : eyeH;
      const ew = new THREE.Mesh(new THREE.BoxGeometry(eyeW, h, 0.03), eyeWhiteMat);
      ew.position.set(side * ex, faceY, faceZ);
      const ep = new THREE.Mesh(new THREE.BoxGeometry(eyeW * 0.58, Math.max(0.03, h * 0.65), 0.04), eyeDarkMat);
      ep.position.set(side * ex, faceY, faceZ - 0.01);
      group.add(ew, ep);
    }
  }

  // Rosy cheeks
  for (const side of [-1, 1]) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.03), cheekMat);
    ch.position.set(side * bw * 0.34, faceY - 0.12, faceZ);
    group.add(ch);
  }

  // Head Accessory (randomized every spawn!)
  const topY = legH + bh;
  if (d.accessory === 'horns') {
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.1), accentMat);
      horn.position.set(side * bw * 0.32, topY + 0.1, 0);
      horn.rotation.z = -side * 0.25;
      group.add(horn);
    }
  } else if (d.accessory === 'ears') {
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.1), bodyMat);
      ear.position.set(side * bw * 0.28, topY + 0.16, 0);
      group.add(ear);
    }
  } else if (d.accessory === 'antenna') {
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.06), bodyMat);
    stem.position.set(0, topY + 0.13, 0);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), accentMat);
    bulb.position.set(0, topY + 0.28, 0);
    group.add(stem, bulb);
  } else if (d.accessory === 'crown') {
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.36), new THREE.MeshLambertMaterial({ color: '#facc15' }));
    crown.position.set(0, topY + 0.08, 0);
    group.add(crown);
  } else if (d.accessory === 'sprout') {
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.06), new THREE.MeshLambertMaterial({ color: '#15803d' }));
    stem.position.set(0, topY + 0.11, 0);
    const leafL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.12), new THREE.MeshLambertMaterial({ color: '#4ade80' }));
    leafL.position.set(-0.12, topY + 0.22, 0);
    leafL.rotation.z = 0.35;
    const leafR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.12), new THREE.MeshLambertMaterial({ color: '#22c55e' }));
    leafR.position.set(0.12, topY + 0.22, 0);
    leafR.rotation.z = -0.35;
    group.add(stem, leafL, leafR);
  } else if (d.accessory === 'bow') {
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.1), new THREE.MeshLambertMaterial({ color: '#fb7185' }));
    bow.position.set(0, topY + 0.07, -bd * 0.2);
    group.add(bow);
  }

  // Cute stubby arms
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 0.16), bodyMat);
    arm.position.set(side * (bw * 0.5 + 0.09), legH + bh * 0.45, -0.05);
    group.add(arm);
    arms.push(arm);
  }

  // Little feet (except slime which bounces)
  const legs = [];
  if (d.bodyShape !== 'slime') {
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, legH, 0.2), accentMat);
      leg.position.set(side * bw * 0.24, legH * 0.5, 0);
      group.add(leg);
      legs.push(leg);
    }
  }

  // 5-pip HP bar above monster (shown when damaged)
  const hpGroup = new THREE.Group();
  hpGroup.position.set(0, topY + 0.48, 0);
  const hpPips = [];
  const pipMatOn = new THREE.MeshBasicMaterial({ color: '#4ade80' });
  const pipMatOff = new THREE.MeshBasicMaterial({ color: '#334155' });
  for (let i = 0; i < 5; i++) {
    const pip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.04), pipMatOn);
    pip.position.set((i - 2) * 0.15, 0, 0);
    hpGroup.add(pip);
    hpPips.push(pip);
  }
  hpGroup.visible = false;
  group.add(hpGroup);

  group.scale.setScalar(d.scale || 0.92);

  return { group, bodyMat, baseColor: new THREE.Color(d.bodyColor || '#a78bfa'), arms, legs, hpGroup, hpPips, pipMatOn, pipMatOff };
}

export class MonsterRenderer {
  constructor(scene) {
    this.scene = scene;
    this.map = new Map();
    this.raycaster = new THREE.Raycaster();
  }

  syncAll(list) {
    const seen = new Set();
    for (const m of list || []) {
      seen.add(m.id);
      let entry = this.map.get(m.id);
      const skinSig = `${m.skin || 'cute'}:${m.zombieTheme?.key || ''}`;
      if (entry && entry.skinSig !== skinSig) {
        this.scene.remove(entry.mesh.group);
        this.map.delete(m.id);
        entry = null;
      }
      if (!entry) {
        const mesh = createMonsterMesh(m);
        mesh.group.userData.monsterId = m.id;
        mesh.group.traverse((c) => { c.userData.monsterId = m.id; });
        mesh.group.position.set(m.x, m.y, m.z);
        mesh.group.rotation.y = m.yaw;
        this.scene.add(mesh.group);
        entry = {
          data: m,
          skinSig,
          mesh,
          targetPos: new THREE.Vector3(m.x, m.y, m.z),
          targetYaw: m.yaw,
          phase: Math.random() * 6.28,
          lastHitAt: m.hitAt || 0,
          flashTimer: 0
        };
        this.map.set(m.id, entry);
      } else {
        if ((m.hitAt || 0) > entry.lastHitAt) {
          entry.lastHitAt = m.hitAt;
          entry.flashTimer = 0.22;
        }
        entry.data = m;
        entry.targetPos.set(m.x, m.y, m.z);
        entry.targetYaw = m.yaw;
      }

      // Update 5-pip HP bar
      const hp = typeof m.hp === 'number' ? m.hp : 5;
      entry.mesh.hpGroup.visible = hp < (m.maxHp || 5);
      for (let i = 0; i < entry.mesh.hpPips.length; i++) {
        entry.mesh.hpPips[i].material = i < hp ? entry.mesh.pipMatOn : entry.mesh.pipMatOff;
      }
    }

    for (const [id, entry] of this.map.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(entry.mesh.group);
        this.map.delete(id);
      }
    }
  }

  clear() {
    for (const entry of this.map.values()) this.scene.remove(entry.mesh.group);
    this.map.clear();
  }

  raycast(origin, direction, maxDist = 5.0) {
    if (this.map.size === 0) return null;
    this.raycaster.set(origin, direction);
    this.raycaster.far = maxDist;
    const roots = [...this.map.values()].map(e => e.mesh.group);
    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length === 0) return null;
    return {
      id: hits[0].object.userData.monsterId,
      point: hits[0].point
    };
  }

  update(dt, cameraPos = null) {
    const f = Math.min(1, dt * 8);
    for (const entry of this.map.values()) {
      const grp = entry.mesh.group;
      const dist = grp.position.distanceTo(entry.targetPos);
      grp.position.lerp(entry.targetPos, f);

      let dyaw = entry.targetYaw - grp.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      grp.rotation.y += dyaw * f;

      // Bouncy cute hop while moving
      entry.phase += dt * (dist > 0.04 ? 8.5 : 3.2);
      const hop = dist > 0.04 ? Math.abs(Math.sin(entry.phase)) * 0.16 : Math.sin(entry.phase) * 0.03;
      grp.position.y = entry.targetPos.y + hop;

      const swing = dist > 0.04 ? Math.sin(entry.phase) * 0.55 : Math.sin(entry.phase) * 0.15;
      if (entry.mesh.arms[0]) entry.mesh.arms[0].rotation.x = swing;
      if (entry.mesh.arms[1]) entry.mesh.arms[1].rotation.x = -swing;
      if (entry.mesh.legs[0]) entry.mesh.legs[0].rotation.x = -swing * 0.7;
      if (entry.mesh.legs[1]) entry.mesh.legs[1].rotation.x = swing * 0.7;

      // Brief red flash when hit
      if (entry.flashTimer > 0) {
        entry.flashTimer = Math.max(0, entry.flashTimer - dt);
        entry.mesh.bodyMat.color.setHex(entry.flashTimer > 0 ? 0xf87171 : entry.mesh.baseColor.getHex());
      }
      if (entry.mesh.hpGroup.visible && cameraPos) {
        entry.mesh.hpGroup.lookAt(cameraPos);
      }
    }
  }
}

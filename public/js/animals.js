import * as THREE from '../vendor/three/three.module.min.js';

function createAnimalMesh(type) {
  const group = new THREE.Group();

  // Aquatic Species: Cute Goldfish & Dolphin!
  if (type === 'goldfish') {
    const orangeMat = new THREE.MeshLambertMaterial({ color: '#fb923c' });
    const brightMat = new THREE.MeshLambertMaterial({ color: '#fdba74' });
    const bellyMat  = new THREE.MeshLambertMaterial({ color: '#fff7ed' });
    const eyeWMat   = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const eyeDMat   = new THREE.MeshLambertMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.44), orangeMat);
    body.position.set(0, 0.22, 0);
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.08, 0.34), bellyMat);
    belly.position.set(0, 0.10, -0.02);
    const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.22), brightMat);
    dorsal.position.set(0, 0.40, 0.02);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.22), brightMat);
    tail.position.set(0, 0.22, 0.31);
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.14), brightMat);
    finL.position.set(-0.17, 0.18, -0.04);
    const finR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.14), brightMat);
    finR.position.set(0.17, 0.18, -0.04);
    for (const side of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.09), eyeWMat);
      ew.position.set(side * 0.125, 0.26, -0.14);
      const ed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.05), eyeDMat);
      ed.position.set(side * 0.13, 0.26, -0.15);
      group.add(ew, ed);
    }
    group.add(body, belly, dorsal, tail, finL, finR);
    return { group, legs: [], tail, fins: [finL, finR], woolCoat: null, aquatic: true };
  }

  if (type === 'dolphin') {
    const blueMat  = new THREE.MeshLambertMaterial({ color: '#38bdf8' });
    const darkMat  = new THREE.MeshLambertMaterial({ color: '#0284c7' });
    const bellyMat = new THREE.MeshLambertMaterial({ color: '#f0f9ff' });
    const eyeMat   = new THREE.MeshLambertMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.44, 1.15), blueMat);
    body.position.set(0, 0.34, 0);
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 1.02), bellyMat);
    belly.position.set(0, 0.14, -0.02);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.36, 0.42), blueMat);
    head.position.set(0, 0.34, -0.72);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.34), darkMat);
    snout.position.set(0, 0.26, -1.04);
    const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.32), darkMat);
    dorsal.position.set(0, 0.64, 0.08);
    dorsal.rotation.x = -0.3;
    const tailStem = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.46), blueMat);
    tailStem.position.set(0, 0.32, 0.78);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.28), darkMat);
    tail.position.set(0, 0.32, 1.06);
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.24), darkMat);
    finL.position.set(-0.38, 0.22, -0.18);
    finL.rotation.z = 0.25;
    const finR = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.24), darkMat);
    finR.position.set(0.38, 0.22, -0.18);
    finR.rotation.z = -0.25;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.08), eyeMat);
      eye.position.set(side * 0.23, 0.38, -0.76);
      group.add(eye);
    }
    group.add(body, belly, head, snout, dorsal, tailStem, tail, finL, finR);
    return { group, legs: [], tail, fins: [finL, finR], woolCoat: null, aquatic: true, isDolphin: true };
  }

  let bodyCol = '#f9a8d4', headCol = '#f9a8d4', legCol = '#f472b6';
  let bodySize = [0.65, 0.52, 0.95], legH = 0.35;

  if (type === 'sheep') {
    bodyCol = '#f8fafc'; headCol = '#e2d5c3'; legCol = '#cbd5e1';
    bodySize = [0.7, 0.58, 0.96];
  } else if (type === 'cow') {
    bodyCol = '#5c3a21'; headCol = '#4a2e19'; legCol = '#3b2416';
    bodySize = [0.75, 0.68, 1.12]; legH = 0.45;
  } else if (type === 'chicken') {
    bodyCol = '#ffffff'; headCol = '#ffffff'; legCol = '#f59e0b';
    bodySize = [0.38, 0.34, 0.48]; legH = 0.22;
  }

  const bodyMat = new THREE.MeshLambertMaterial({ color: bodyCol });
  const headMat = new THREE.MeshLambertMaterial({ color: headCol });
  const legMat = new THREE.MeshLambertMaterial({ color: legCol });
  const eyeMat = new THREE.MeshLambertMaterial({ color: '#0f172a' });

  const body = new THREE.Mesh(new THREE.BoxGeometry(...bodySize), bodyMat);
  body.position.set(0, legH + bodySize[1] / 2, 0);
  group.add(body);

  // Cow white spots
  if (type === 'cow') {
    const spotMat = new THREE.MeshLambertMaterial({ color: '#f1f5f9' });
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.26, 0.35), spotMat);
    s1.position.set(0, legH + bodySize[1] / 2 + 0.08, 0.12);
    group.add(s1);
  }

  // Sheep wool coat (hidden when sheared)
  let woolCoat = null;
  if (type === 'sheep') {
    woolCoat = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 0.68, 1.04),
      new THREE.MeshLambertMaterial({ color: '#ffffff' })
    );
    woolCoat.position.copy(body.position);
    group.add(woolCoat);
  }

  // Head
  const hScale = type === 'chicken' ? 0.26 : 0.42;
  const head = new THREE.Mesh(new THREE.BoxGeometry(hScale, hScale, hScale), headMat);
  head.position.set(0, legH + bodySize[1] * 0.72, -bodySize[2] / 2 - hScale * 0.35);
  group.add(head);

  // Eyes
  const eyeGeo = new THREE.BoxGeometry(0.06, 0.06, 0.02);
  const le = new THREE.Mesh(eyeGeo, eyeMat);
  le.position.set(-hScale * 0.25, 0.04, -hScale / 2 - 0.01);
  const re = new THREE.Mesh(eyeGeo, eyeMat);
  re.position.set(hScale * 0.25, 0.04, -hScale / 2 - 0.01);
  head.add(le, re);

  // Snout / Beak
  if (type === 'pig') {
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.1), new THREE.MeshLambertMaterial({ color: '#f472b6' }));
    snout.position.set(0, -0.05, -hScale / 2 - 0.05);
    head.add(snout);
  } else if (type === 'chicken') {
    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.12), new THREE.MeshLambertMaterial({ color: '#f59e0b' }));
    beak.position.set(0, -0.02, -hScale / 2 - 0.06);
    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.14), new THREE.MeshLambertMaterial({ color: '#ef4444' }));
    comb.position.set(0, hScale / 2 + 0.04, 0);
    head.add(beak, comb);
  }

  // Legs
  const legs = [];
  const legW = type === 'chicken' ? 0.07 : 0.16;
  const legGeo = new THREE.BoxGeometry(legW, legH, legW);
  const legOffsets = type === 'chicken'
    ? [[-0.1, 0], [0.1, 0]]
    : [[-bodySize[0] * 0.32, -bodySize[2] * 0.32], [bodySize[0] * 0.32, -bodySize[2] * 0.32], [-bodySize[0] * 0.32, bodySize[2] * 0.32], [bodySize[0] * 0.32, bodySize[2] * 0.32]];
  for (const [lx, lz] of legOffsets) {
    const l = new THREE.Mesh(legGeo, legMat);
    l.position.set(lx, legH / 2, lz);
    group.add(l);
    legs.push(l);
  }

  return { group, legs, woolCoat };
}

export class AnimalRenderer {
  constructor(scene) {
    this.scene = scene;
    this.map = new Map();
    this.raycaster = new THREE.Raycaster();
  }

  syncAll(list) {
    const seen = new Set();
    for (const a of list || []) {
      seen.add(a.id);
      let entry = this.map.get(a.id);
      if (!entry) {
        const mesh = createAnimalMesh(a.type);
        mesh.group.userData.animalId = a.id;
        mesh.group.userData.animalType = a.type;
        mesh.group.traverse((c) => { c.userData.animalId = a.id; c.userData.animalType = a.type; });
        mesh.group.position.set(a.x, a.y, a.z);
        mesh.group.rotation.y = a.yaw;
        this.scene.add(mesh.group);
        entry = {
          data: a,
          mesh,
          targetPos: new THREE.Vector3(a.x, a.y, a.z),
          targetYaw: a.yaw,
          phase: Math.random() * 10
        };
        this.map.set(a.id, entry);
      } else {
        entry.data = a;
        entry.targetPos.set(a.x, a.y, a.z);
        entry.targetYaw = a.yaw;
      }
      if (entry.mesh.woolCoat) {
        entry.mesh.woolCoat.visible = !a.sheared;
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

  raycast(origin, direction, maxDist = 5.5) {
    if (this.map.size === 0) return null;
    this.raycaster.set(origin, direction);
    this.raycaster.far = maxDist;
    const roots = [...this.map.values()].map(e => e.mesh.group);
    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length === 0) return null;
    const obj = hits[0].object;
    return {
      id: obj.userData.animalId,
      type: obj.userData.animalType,
      point: hits[0].point
    };
  }

  update(dt) {
    const f = Math.min(1, dt * 8);
    for (const entry of this.map.values()) {
      const grp = entry.mesh.group;
      const dist = grp.position.distanceTo(entry.targetPos);
      grp.position.lerp(entry.targetPos, f);
      let dyaw = entry.targetYaw - grp.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      grp.rotation.y += dyaw * f;

      if (entry.mesh.aquatic) {
        entry.phase += dt * (entry.mesh.isDolphin ? 7.5 : 10.5);
        if (entry.mesh.tail) {
          if (entry.mesh.isDolphin) entry.mesh.tail.rotation.x = Math.sin(entry.phase) * 0.42;
          else entry.mesh.tail.rotation.y = Math.sin(entry.phase) * 0.55;
        }
        if (entry.mesh.fins) {
          const fw = Math.sin(entry.phase * 0.9) * 0.25;
          if (entry.mesh.fins[0]) entry.mesh.fins[0].rotation.z = 0.2 + fw;
          if (entry.mesh.fins[1]) entry.mesh.fins[1].rotation.z = -0.2 - fw;
        }
      } else if (dist > 0.02) {
        entry.phase += dt * 11;
        entry.mesh.legs.forEach((l, i) => {
          l.rotation.x = Math.sin(entry.phase + (i % 2 ? Math.PI : 0)) * 0.45;
        });
      } else {
        entry.mesh.legs.forEach((l) => { l.rotation.x *= 0.8; });
      }
    }
  }
}

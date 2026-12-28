import * as THREE from '../vendor/three/three.module.min.js';

function makeSignCanvasTexture(lines, bgColor, borderColor, textColor) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 112;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 100, 12);
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = 'bold 21px Pretendard, Malgun Gothic, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const arr = lines.slice(0, 3);
  const startY = 56 - ((arr.length - 1) * 26) / 2;
  arr.forEach((line, i) => ctx.fillText(line.slice(0, 18), 128, startY + i * 26));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBillboardSprite(lines, bgColor, borderColor, textColor, scaleW = 1.9, scaleH = 0.85) {
  const tex = makeSignCanvasTexture(lines, bgColor, borderColor, textColor);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleW, scaleH, 1);
  return sp;
}

function makeFixedSignPlane(lines, bgColor, borderColor, textColor, w = 1.65, h = 0.72) {
  const tex = makeSignCanvasTexture(lines, bgColor, borderColor, textColor);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  return mesh;
}

export class WorldExtras {
  constructor(scene) {
    this.scene = scene;
    this.signGroup = new THREE.Group();
    this.portalGroup = new THREE.Group();
    this.remoteGroup = new THREE.Group();
    this.beaconGroup = new THREE.Group();
    this.npcGroup = new THREE.Group();
    this.evacGroup = new THREE.Group();
    this.trainGroup = new THREE.Group();
    this.scene.add(this.signGroup, this.portalGroup, this.remoteGroup, this.beaconGroup, this.npcGroup, this.evacGroup, this.trainGroup);
    this._npcRigs = [];
    this._evacuees = [];
    this._trainMeshes = new Map(); // trainId -> { group, unitMeshes: [], targetUnits: [] }
    this._trainSteams = [];

    this.ignitedTnts = []; // { mesh, mat, light, x, y, z, startTime, endTime, sparkAcc }
    this.explosions = [];  // { flashLight, core, outer, ring, debris, smokes, age, maxAge }
    this.fuseSparks = [];  // { meshes, light, age, maxAge }
    this.emotes = [];      // { sprite, targetFn, life }
    this._sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    this._smokeGeo = new THREE.BoxGeometry(0.65, 0.65, 0.65);
    this._sphereGeo = new THREE.SphereGeometry(1, 14, 10);
    this._ringGeo = new THREE.RingGeometry(0.75, 1.0, 28);
  }

  _clearGroup(g) {
    while (g.children.length > 0) {
      const ch = g.children[0];
      ch.material?.map?.dispose();
      ch.material?.dispose();
      g.remove(ch);
    }
  }

  syncSigns(signsObj) {
    while (this.signGroup.children.length > 0) {
      const ch = this.signGroup.children[0];
      ch.geometry?.dispose?.();
      ch.material?.map?.dispose?.();
      ch.material?.dispose?.();
      this.signGroup.remove(ch);
    }
    for (const s of Object.values(signsObj || {})) {
      const lines = String(s.text || '표지판').split('\n');
      if (s.fixed) {
        // Front-facing fixed 3D sign plane (does NOT track camera!)
        const plane = makeFixedSignPlane(lines, 'rgba(110, 66, 28, 0.96)', '#fde68a', '#ffffff', 1.55, 0.68);
        const f = Number(s.facing ?? 2) & 3;
        // facing: 0=N(-Z), 1=E(+X), 2=S(+Z), 3=W(-X); plane front (+Z) faces the viewer in front of the sign!
        const rotMap = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];
        plane.rotation.y = rotMap[f];
        const off = 0.09;
        const ox = f === 1 ? off : (f === 3 ? -off : 0);
        const oz = f === 2 ? off : (f === 0 ? -off : 0);
        plane.position.set(s.x + 0.5 + ox, s.y + 0.88, s.z + 0.5 + oz);
        plane.userData = { bx: s.x, by: s.y, bz: s.z };
        this.signGroup.add(plane);
      } else {
        const sp = makeBillboardSprite(lines, 'rgba(120, 72, 32, 0.92)', '#fde68a', '#ffffff', 1.85, 0.8);
        sp.position.set(s.x + 0.5, s.y + 1.35, s.z + 0.5);
        sp.userData = { bx: s.x, by: s.y, bz: s.z };
        this.signGroup.add(sp);
      }
    }
  }

  syncPortals(portalsObj) {
    this._clearGroup(this.portalGroup);
    for (const p of Object.values(portalsObj || {})) {
      const sp = makeBillboardSprite([`🌀 ${p.channel || '기본'}`], 'rgba(88, 28, 135, 0.85)', '#c084fc', '#f5d0fe', 1.5, 0.45);
      sp.position.set(p.x + 0.5, p.y + 1.45, p.z + 0.5);
      this.portalGroup.add(sp);
    }
  }

  setBeaconsVisible(visible) {
    this.isAdminView = !!visible;
    this.syncBeacons(this._lastBeacons || {});
  }

  syncBeacons(beaconsObj) {
    this._lastBeacons = beaconsObj || {};
    while (this.beaconGroup.children.length > 0) {
      const ch = this.beaconGroup.children[0];
      ch.geometry?.dispose?.();
      ch.material?.map?.dispose?.();
      ch.material?.dispose?.();
      this.beaconGroup.remove(ch);
    }
    for (const b of Object.values(this._lastBeacons)) {
      if (b.stealth && !this.isAdminView) continue;
      // Lightweight single 4-sided vertical sky beam (low GPU cost)
      const beamGeo = new THREE.BoxGeometry(0.22, 32, 0.22);
      const beamMat = new THREE.MeshBasicMaterial({
        color: b.stealth ? 0xc084fc : 0x38bdf8,
        transparent: true,
        opacity: b.stealth ? 0.36 : 0.45,
        depthWrite: false
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(b.x + 0.5, b.y + 17, b.z + 0.5);
      this.beaconGroup.add(beam);

      const sp = makeBillboardSprite(
        [b.stealth ? '👻 투명 비콘' : '🛡️ 보호 비콘'],
        b.stealth ? 'rgba(59, 7, 100, 0.86)' : 'rgba(15, 23, 42, 0.86)',
        b.stealth ? '#c084fc' : '#38bdf8',
        b.stealth ? '#f5d0fe' : '#fde047',
        1.45, 0.44
      );
      sp.position.set(b.x + 0.5, b.y + 1.55, b.z + 0.5);
      this.beaconGroup.add(sp);
    }
  }

  syncRemoteLinks(links) {
    this._clearGroup(this.remoteGroup);
    for (const key of links || []) {
      const [x, y, z] = String(key).split(',').map(Number);
      if (!Number.isFinite(x)) continue;
      const sp = makeBillboardSprite(['📡 원격 TNT'], 'rgba(127, 29, 29, 0.88)', '#ef4444', '#fef08a', 1.25, 0.42);
      sp.position.set(x + 0.5, y + 1.32, z + 0.5);
      this.remoteGroup.add(sp);
    }
  }

  burnFuse(x, y, z) {
    const cx = x + 0.5, cy = y + 0.12, cz = z + 0.5;
    const light = new THREE.PointLight(0xf97316, 2.8, 6, 1.6);
    light.position.set(cx, cy + 0.25, cz);
    this.scene.add(light);

    const sparks = [];
    const cols = [0xffffff, 0xfef08a, 0xf97316, 0xef4444];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true, opacity: 1 });
      const m = new THREE.Mesh(this._sparkGeo, mat);
      m.position.set(cx + (Math.random() - 0.5) * 0.25, cy, cz + (Math.random() - 0.5) * 0.25);
      m.scale.setScalar(0.55 + Math.random() * 0.45);
      this.scene.add(m);
      sparks.push({
        mesh: m, mat,
        vx: (Math.random() - 0.5) * 2.4,
        vy: 1.8 + Math.random() * 2.4,
        vz: (Math.random() - 0.5) * 2.4
      });
    }
    this.fuseSparks.push({ sparks, light, age: 0, maxAge: 0.32 });
  }

  igniteTNT(x, y, z, durationMs = 2800, colorHex = 0xef4444, lightHex = 0xff7a1a) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.06, 1.06), mat);
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.scene.add(mesh);

    const light = new THREE.PointLight(lightHex, 2.2, 8, 1.5);
    light.position.set(x + 0.5, y + 1.15, z + 0.5);
    this.scene.add(light);

    const now = performance.now();
    this.ignitedTnts.push({
      mesh, mat, light, colorHex,
      x: x + 0.5, y: y + 0.5, z: z + 0.5,
      startTime: now, endTime: now + Math.max(250, Number(durationMs) || 2800),
      sparkAcc: 0
    });
  }

  explodeFillBomb(x, y, z) {
    const cx = x + 0.5, cy = y + 0.5, cz = z + 0.5;
    const flashLight = new THREE.PointLight(0x4ade80, 12, 24, 1.35);
    flashLight.position.set(cx, cy + 0.5, cz);
    this.scene.add(flashLight);

    const coreMat = new THREE.MeshBasicMaterial({ color: 0xecfdf5, transparent: true, opacity: 0.92, depthWrite: false });
    const core = new THREE.Mesh(this._sphereGeo, coreMat);
    core.position.set(cx, cy, cz);
    core.scale.setScalar(0.5);
    this.scene.add(core);

    const outerMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.68, depthWrite: false });
    const outer = new THREE.Mesh(this._sphereGeo, outerMat);
    outer.position.set(cx, cy, cz);
    outer.scale.setScalar(0.8);
    this.scene.add(outer);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0x86efac, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, cy + 0.1, cz);
    ring.scale.setScalar(0.6);
    this.scene.add(ring);

    const debris = [];
    const cols = [0x4ade80, 0x22c55e, 0xa16207, 0x78350f, 0xbbf7d0];
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true, opacity: 1 });
      const m = new THREE.Mesh(this._sparkGeo, mat);
      m.position.set(cx + (Math.random() - 0.5) * 0.8, cy + (Math.random() - 0.5) * 0.8, cz + (Math.random() - 0.5) * 0.8);
      m.scale.setScalar(0.8 + Math.random() * 0.9);
      this.scene.add(m);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.7;
      const spd = 4 + Math.random() * 7;
      debris.push({
        mesh: m, mat,
        vx: Math.cos(theta) * Math.sin(phi) * spd,
        vy: Math.cos(phi) * spd + 3 + Math.random() * 3,
        vz: Math.sin(theta) * Math.sin(phi) * spd,
        spinX: (Math.random() - 0.5) * 10,
        spinY: (Math.random() - 0.5) * 10,
        life: 0.75 + Math.random() * 0.55,
        maxLife: 1.3
      });
    }

    const smokes = [];
    const dustCols = [0x92400e, 0x78350f, 0x16a34a, 0x15803d];
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: dustCols[i % dustCols.length], transparent: true, opacity: 0.7, depthWrite: false });
      const m = new THREE.Mesh(this._smokeGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 2.0;
      m.position.set(cx + Math.cos(ang) * r, cy + Math.random() * 1.2, cz + Math.sin(ang) * r);
      const baseScale = 0.6 + Math.random() * 0.7;
      m.scale.setScalar(baseScale);
      this.scene.add(m);
      smokes.push({
        mesh: m, mat,
        vx: Math.cos(ang) * (0.6 + Math.random() * 1.4),
        vy: 1.4 + Math.random() * 2.2,
        vz: Math.sin(ang) * (0.6 + Math.random() * 1.4),
        baseScale,
        life: 1.0 + Math.random() * 0.5,
        maxLife: 1.5
      });
    }

    this.explosions.push({ flashLight, core, coreMat, outer, outerMat, ring, ringMat, debris, smokes, age: 0, maxAge: 1.6, isFill: true });
  }

  explodeWaterBomb(x, y, z) {
    const cx = x + 0.5, cy = y + 0.5, cz = z + 0.5;
    const flashLight = new THREE.PointLight(0x38bdf8, 12, 24, 1.35);
    flashLight.position.set(cx, cy + 0.5, cz);
    this.scene.add(flashLight);

    const coreMat = new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.92, depthWrite: false });
    const core = new THREE.Mesh(this._sphereGeo, coreMat);
    core.position.set(cx, cy, cz);
    core.scale.setScalar(0.5);
    this.scene.add(core);

    const outerMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.65, depthWrite: false });
    const outer = new THREE.Mesh(this._sphereGeo, outerMat);
    outer.position.set(cx, cy, cz);
    outer.scale.setScalar(0.8);
    this.scene.add(outer);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, cy + 0.1, cz);
    ring.scale.setScalar(0.6);
    this.scene.add(ring);

    const debris = [];
    const cols = [0xe0f2fe, 0x7dd3fc, 0x38bdf8, 0x0284c7, 0xffffff];
    for (let i = 0; i < 34; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true, opacity: 0.95 });
      const m = new THREE.Mesh(this._sparkGeo, mat);
      m.position.set(cx + (Math.random() - 0.5) * 0.8, cy + (Math.random() - 0.5) * 0.8, cz + (Math.random() - 0.5) * 0.8);
      m.scale.setScalar(0.75 + Math.random() * 0.9);
      this.scene.add(m);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.72;
      const spd = 4.5 + Math.random() * 7.5;
      debris.push({
        mesh: m, mat,
        vx: Math.cos(theta) * Math.sin(phi) * spd,
        vy: Math.cos(phi) * spd + 3.2 + Math.random() * 3,
        vz: Math.sin(theta) * Math.sin(phi) * spd,
        spinX: (Math.random() - 0.5) * 10,
        spinY: (Math.random() - 0.5) * 10,
        life: 0.75 + Math.random() * 0.55,
        maxLife: 1.3
      });
    }

    const smokes = [];
    const mistCols = [0xbae6fd, 0x7dd3fc, 0x38bdf8, 0xe0f2fe];
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: mistCols[i % mistCols.length], transparent: true, opacity: 0.6, depthWrite: false });
      const m = new THREE.Mesh(this._smokeGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 2.0;
      m.position.set(cx + Math.cos(ang) * r, cy + Math.random() * 1.2, cz + Math.sin(ang) * r);
      const baseScale = 0.65 + Math.random() * 0.75;
      m.scale.setScalar(baseScale);
      this.scene.add(m);
      smokes.push({
        mesh: m, mat,
        vx: Math.cos(ang) * (0.6 + Math.random() * 1.4),
        vy: 1.4 + Math.random() * 2.0,
        vz: Math.sin(ang) * (0.6 + Math.random() * 1.4),
        baseScale,
        life: 1.0 + Math.random() * 0.5,
        maxLife: 1.5
      });
    }

    this.explosions.push({ flashLight, core, coreMat, outer, outerMat, ring, ringMat, debris, smokes, age: 0, maxAge: 1.6, isFill: true });
  }

  explodeFlattenBomb(x, y, z) {
    const cx = x + 0.5, cy = y + 1.5, cz = z + 0.5;
    const flashLight = new THREE.PointLight(0xfacc15, 13, 26, 1.35);
    flashLight.position.set(cx, cy + 0.5, cz);
    this.scene.add(flashLight);

    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfefce8, transparent: true, opacity: 0.94, depthWrite: false });
    const core = new THREE.Mesh(this._sphereGeo, coreMat);
    core.position.set(cx, cy, cz);
    core.scale.setScalar(0.5);
    this.scene.add(core);

    const outerMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72, depthWrite: false });
    const outer = new THREE.Mesh(this._sphereGeo, outerMat);
    outer.position.set(cx, cy, cz);
    outer.scale.setScalar(0.9);
    this.scene.add(outer);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, y + 0.15, cz);
    ring.scale.setScalar(0.7);
    this.scene.add(ring);

    const debris = [];
    const cols = [0xfef08a, 0xfacc15, 0xf59e0b, 0x94a3b8, 0x475569];
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true, opacity: 1 });
      const m = new THREE.Mesh(this._sparkGeo, mat);
      m.position.set(cx + (Math.random() - 0.5) * 2.2, cy + (Math.random() - 0.5) * 1.6, cz + (Math.random() - 0.5) * 2.2);
      m.scale.setScalar(0.8 + Math.random() * 1.0);
      this.scene.add(m);
      const theta = Math.random() * Math.PI * 2;
      const spd = 5 + Math.random() * 9;
      debris.push({
        mesh: m, mat,
        vx: Math.cos(theta) * spd,
        vy: 3 + Math.random() * 6,
        vz: Math.sin(theta) * spd,
        spinX: (Math.random() - 0.5) * 12,
        spinY: (Math.random() - 0.5) * 12,
        life: 0.75 + Math.random() * 0.55,
        maxLife: 1.3
      });
    }

    const smokes = [];
    const dustCols = [0x78716c, 0x57534e, 0xa8a29e, 0xf59e0b];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: dustCols[i % dustCols.length], transparent: true, opacity: 0.65, depthWrite: false });
      const m = new THREE.Mesh(this._smokeGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 2.4;
      m.position.set(cx + Math.cos(ang) * r, y + 0.5 + Math.random() * 2.0, cz + Math.sin(ang) * r);
      const baseScale = 0.7 + Math.random() * 0.75;
      m.scale.setScalar(baseScale);
      this.scene.add(m);
      smokes.push({
        mesh: m, mat,
        vx: Math.cos(ang) * (0.8 + Math.random() * 1.5),
        vy: 1.4 + Math.random() * 2.2,
        vz: Math.sin(ang) * (0.8 + Math.random() * 1.5),
        baseScale,
        life: 1.0 + Math.random() * 0.5,
        maxLife: 1.5
      });
    }

    this.explosions.push({ flashLight, core, coreMat, outer, outerMat, ring, ringMat, debris, smokes, age: 0, maxAge: 1.65, isFill: true });
  }

  explodeTNT(x, y, z) {
    const cx = x + 0.5, cy = y + 0.5, cz = z + 0.5;

    // 1. Intense blast flash light (illuminates crater & night sky!)
    const flashLight = new THREE.PointLight(0xffaa44, 14, 28, 1.35);
    flashLight.position.set(cx, cy + 0.5, cz);
    this.scene.add(flashLight);

    // 2. Inner white-yellow fireball core + outer fiery orange sphere
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.96, depthWrite: false });
    const core = new THREE.Mesh(this._sphereGeo, coreMat);
    core.position.set(cx, cy, cz);
    core.scale.setScalar(0.4);
    this.scene.add(core);

    const outerMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.78, depthWrite: false });
    const outer = new THREE.Mesh(this._sphereGeo, outerMat);
    outer.position.set(cx, cy, cz);
    outer.scale.setScalar(0.6);
    this.scene.add(outer);

    // 3. Expanding horizontal shockwave ring
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, cy + 0.1, cz);
    ring.scale.setScalar(0.5);
    this.scene.add(ring);

    // 4. Radial fiery embers & glowing sparks (36 cubes)
    const debris = [];
    const sparkColors = [0xffffff, 0xfef08a, 0xfacc15, 0xf97316, 0xef4444];
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: sparkColors[i % sparkColors.length],
        transparent: true,
        opacity: 1
      });
      const m = new THREE.Mesh(this._sparkGeo, mat);
      m.position.set(cx + (Math.random() - 0.5) * 0.6, cy + (Math.random() - 0.5) * 0.6, cz + (Math.random() - 0.5) * 0.6);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.75;
      const spd = 6 + Math.random() * 11;
      const s = 0.7 + Math.random() * 1.1;
      m.scale.setScalar(s);
      this.scene.add(m);
      debris.push({
        mesh: m, mat,
        vx: Math.cos(theta) * Math.sin(phi) * spd,
        vy: Math.cos(phi) * spd + 3.5 + Math.random() * 4,
        vz: Math.sin(theta) * Math.sin(phi) * spd,
        spinX: (Math.random() - 0.5) * 12,
        spinY: (Math.random() - 0.5) * 12,
        life: 0.75 + Math.random() * 0.65,
        maxLife: 1.4
      });
    }

    // 5. Rising billowing mushroom smoke puffs (16 voxel cubes)
    const smokes = [];
    const smokeColors = [0x334155, 0x475569, 0x1e293b, 0x64748b];
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: smokeColors[i % smokeColors.length],
        transparent: true,
        opacity: 0.78,
        depthWrite: false
      });
      const m = new THREE.Mesh(this._smokeGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.6;
      m.position.set(cx + Math.cos(ang) * r, cy + Math.random() * 1.0, cz + Math.sin(ang) * r);
      const baseScale = 0.7 + Math.random() * 0.9;
      m.scale.setScalar(baseScale);
      this.scene.add(m);
      smokes.push({
        mesh: m, mat,
        vx: Math.cos(ang) * (0.8 + Math.random() * 1.8),
        vy: 1.8 + Math.random() * 2.8,
        vz: Math.sin(ang) * (0.8 + Math.random() * 1.8),
        baseScale,
        life: 1.1 + Math.random() * 0.7,
        maxLife: 1.8
      });
    }

    this.explosions.push({ flashLight, core, coreMat, outer, outerMat, ring, ringMat, debris, smokes, age: 0, maxAge: 1.85 });
  }

  spawnEmote(emoji, label, posVec) {
    const sp = makeBillboardSprite([`${emoji} ${label}`], 'rgba(15, 23, 42, 0.86)', '#38bdf8', '#ffffff', 1.7, 0.55);
    sp.position.set(posVec.x, posVec.y + 2.6, posVec.z);
    this.scene.add(sp);
    this.emotes.push({ sprite: sp, life: 2.6 });
  }

  update(dt, playerPos = null, worldRenderer = null) {
    const now = performance.now();
    // Distance + chunk-loaded culling for signs, portals, NPCs, pylon & trains (throttled to 4Hz for low-spec CPU savings!)
    if (playerPos && (now - (this._lastCullAt || 0) >= 250)) {
      this._lastCullAt = now;
      const streaming = !!(worldRenderer && worldRenderer.streaming);
      const chunks = streaming ? worldRenderer.chunkGroups : null;
      const isChunkLoaded = (x, z) => !streaming || chunks.has(`${Math.floor(x / 16)},${Math.floor(z / 16)}`);

      const SIGN_MAX_DIST_SQ = 42 * 42;
      for (let i = 0; i < this.signGroup.children.length; i++) {
        const ch = this.signGroup.children[i];
        const dx = ch.position.x - playerPos.x;
        const dy = ch.position.y - playerPos.y;
        const dz = ch.position.z - playerPos.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        const bx = ch.userData?.bx ?? ch.position.x;
        const bz = ch.userData?.bz ?? ch.position.z;
        ch.visible = distSq <= SIGN_MAX_DIST_SQ && isChunkLoaded(bx, bz);
      }
      const PORTAL_MAX_DIST_SQ = 56 * 56;
      for (let i = 0; i < this.portalGroup.children.length; i++) {
        const ch = this.portalGroup.children[i];
        const dx = ch.position.x - playerPos.x;
        const dz = ch.position.z - playerPos.z;
        ch.visible = (dx * dx + dz * dz) <= PORTAL_MAX_DIST_SQ && isChunkLoaded(ch.position.x, ch.position.z);
      }
      if (this._pylonGroup) {
        this._pylonGroup.visible = isChunkLoaded(this._pylonGroup.position.x, this._pylonGroup.position.z);
      }
      if (this._npcRigs) {
        const NPC_MAX_DIST_SQ = 58 * 58;
        for (let i = 0; i < this._npcRigs.length; i++) {
          const g = this._npcRigs[i].group;
          const dx = g.position.x - playerPos.x;
          const dz = g.position.z - playerPos.z;
          g.visible = (dx * dx + dz * dz) <= NPC_MAX_DIST_SQ && isChunkLoaded(g.position.x, g.position.z);
        }
      }
      if (this._trainMeshes && this._trainMeshes.size > 0) {
        const TRAIN_MAX_DIST_SQ = 115 * 115;
        for (const rec of this._trainMeshes.values()) {
          const head = rec.unitMeshes[0];
          if (!head) continue;
          const dx = head.position.x - playerPos.x;
          const dz = head.position.z - playerPos.z;
          const vis = (dx * dx + dz * dz) <= TRAIN_MAX_DIST_SQ;
          for (let i = 0; i < rec.unitMeshes.length; i++) {
            rec.unitMeshes[i].visible = vis;
          }
        }
      }
    }
    for (let i = this.ignitedTnts.length - 1; i >= 0; i--) {
      const t = this.ignitedTnts[i];
      if (now >= t.endTime) {
        this.scene.remove(t.mesh);
        this.scene.remove(t.light);
        t.mesh.geometry.dispose();
        t.mat.dispose();
        this.ignitedTnts.splice(i, 1);
      } else {
        const prog = Math.max(0, Math.min(1, (now - t.startTime) / (t.endTime - t.startTime)));
        // Accelerate flashing & swelling as detonation nears!
        const freq = 0.015 + prog * 0.065;
        const flash = Math.sin(now * freq) > 0;
        t.mat.color.setHex(flash ? 0xffffff : (t.colorHex || 0xef4444));
        t.mat.opacity = 0.55 + prog * 0.4;
        const swell = 1.03 + prog * 0.28 + Math.abs(Math.sin(now * freq * 0.8)) * 0.14;
        t.mesh.scale.setScalar(swell);
        t.light.intensity = (flash ? 3.2 : 1.0) + prog * 2.5;
      }
    }

    // Update multi-stage TNT explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.age += dt;

      // Flash light decays rapidly over 0.65s
      const flashT = Math.max(0, 1 - ex.age / 0.65);
      ex.flashLight.intensity = 14 * flashT * flashT;

      // Core & outer fireballs expand & fade over 0.45s / 0.65s
      const coreP = Math.min(1, ex.age / 0.42);
      ex.core.visible = coreP < 1;
      ex.core.scale.setScalar(0.4 + coreP * 3.4);
      ex.coreMat.opacity = (1 - coreP) * 0.95;

      const outerP = Math.min(1, ex.age / 0.65);
      ex.outer.visible = outerP < 1;
      ex.outer.scale.setScalar(0.6 + outerP * 4.5);
      ex.outerMat.opacity = (1 - outerP) * 0.72;
      if (!ex.isFill && outerP > 0.45) ex.outerMat.color.setHex(0xdc2626);

      // Shockwave ring expands quickly over 0.55s
      const ringP = Math.min(1, ex.age / 0.55);
      ex.ring.visible = ringP < 1;
      ex.ring.scale.setScalar(0.5 + ringP * 8.5);
      ex.ringMat.opacity = (1 - ringP) * 0.85;

      // Sparks / fiery debris
      for (const d of ex.debris) {
        if (d.life <= 0) { d.mesh.visible = false; continue; }
        d.life -= dt;
        d.vy -= 18 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.x += d.spinX * dt;
        d.mesh.rotation.y += d.spinY * dt;
        d.mat.opacity = Math.max(0, d.life / 0.6);
      }

      // Billowing smoke puffs
      for (const s of ex.smokes) {
        if (s.life <= 0) { s.mesh.visible = false; continue; }
        s.life -= dt;
        s.vx *= 0.96;
        s.vz *= 0.96;
        s.vy *= 0.985;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.y += dt * 0.8;
        const p = 1 - Math.max(0, s.life / s.maxLife);
        s.mesh.scale.setScalar(s.baseScale * (1 + p * 2.1));
        s.mat.opacity = Math.max(0, (1 - p) * 0.7);
      }

      if (ex.age >= ex.maxAge) {
        this.scene.remove(ex.flashLight, ex.core, ex.outer, ex.ring);
        ex.coreMat.dispose();
        ex.outerMat.dispose();
        ex.ringMat.dispose();
        for (const d of ex.debris) { this.scene.remove(d.mesh); d.mat.dispose(); }
        for (const s of ex.smokes) { this.scene.remove(s.mesh); s.mat.dispose(); }
        this.explosions.splice(i, 1);
      }
    }

    // Update burning fuse spark bursts
    for (let i = this.fuseSparks.length - 1; i >= 0; i--) {
      const f = this.fuseSparks[i];
      f.age += dt;
      const p = Math.min(1, f.age / f.maxAge);
      f.light.intensity = 2.8 * (1 - p);
      for (const s of f.sparks) {
        s.vy -= 9 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mat.opacity = 1 - p;
      }
      if (f.age >= f.maxAge) {
        this.scene.remove(f.light);
        for (const s of f.sparks) { this.scene.remove(s.mesh); s.mat.dispose(); }
        this.fuseSparks.splice(i, 1);
      }
    }

    for (let i = this.emotes.length - 1; i >= 0; i--) {
      const e = this.emotes[i];
      e.life -= dt;
      if (e.life <= 0) {
        this.scene.remove(e.sprite);
        e.sprite.material.map.dispose();
        e.sprite.material.dispose();
        this.emotes.splice(i, 1);
      } else {
        e.sprite.position.y += dt * 0.45;
        e.sprite.material.opacity = Math.min(1, e.life);
      }
    }

    this._updateElevator(dt);
    this._updateTrains(dt);
    this._updateEvacuees(dt);
    // Subtle typing / idle animation for staff NPCs
    if (this._npcRigs && this._npcRigs.length > 0) {
      const t = now * 0.008;
      for (let i = 0; i < this._npcRigs.length; i++) {
        const rig = this._npcRigs[i];
        if (rig.pose === 'standing') {
          rig.leftArm.rotation.x = Math.sin(t * 0.8 + i) * 0.12;
          rig.rightArm.rotation.x = -Math.sin(t * 0.8 + i) * 0.12;
          rig.head.rotation.y = Math.sin(t * 0.35 + i) * 0.18;
          rig.head.rotation.x = Math.sin(t * 0.4 + i) * 0.04;
        } else {
          rig.leftArm.rotation.x = -1.15 + Math.sin(t * 2.4 + i) * 0.14;
          rig.rightArm.rotation.x = -1.15 + Math.cos(t * 2.7 + i) * 0.14;
          rig.head.rotation.y = Math.sin(t * 0.35 + i) * 0.12;
          rig.head.rotation.x = 0.12 + Math.sin(t * 0.5 + i) * 0.04;
        }
      }
    }
  }

  // ---- Real Animated 3D Elevator Cabs & Rooftop Helicopters (Center, Celesville, Subway Stations, Police/Fire Helis!) ----
  _buildHelicopterMesh(cfg) {
    const g = new THREE.Group();
    const cx = (cfg.minX + cfg.maxX) * 0.5;
    const cz = (cfg.minZ + cfg.maxZ) * 0.5;
    const isFire = cfg.theme === 'fire';
    const primaryCol = isFire ? 0xdc2626 : 0x1d4ed8;
    const accentCol  = isFire ? 0xfacc15 : 0xf8fafc;

    const bodyMat   = new THREE.MeshLambertMaterial({ color: primaryCol });
    const accentMat = new THREE.MeshLambertMaterial({ color: accentCol });
    const darkMat   = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const glassMat  = new THREE.MeshLambertMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.48 });
    const floorMat  = new THREE.MeshLambertMaterial({ color: 0x475569 });

    // Landing skids (sit flush at local y=1.02 so players step straight onto cabin floor y=1.0!)
    for (const sx of [-1.45, 1.45]) {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 4.2), darkMat);
      skid.position.set(cx + sx, 1.07, cz);
      g.add(skid);
    }
    // Cabin floor deck (top flush at y = 1.005)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.18, 3.6), floorMat);
    deck.position.set(cx, 0.91, cz);
    g.add(deck);

    // Front nose & cockpit windshield (+Z forward)
    const nose = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.0, 1.2), bodyMat);
    nose.position.set(cx, 1.5, cz + 2.0);
    const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.25, 1.24), accentMat);
    noseStripe.position.set(cx, 1.35, cz + 2.0);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.25, 0.18), glassMat);
    windshield.position.set(cx, 2.55, cz + 1.85);
    windshield.rotation.x = -0.32;
    g.add(nose, noseStripe, windshield);

    // Rear cabin bulkhead & ceiling canopy (open sides for walk-in boarding & 360° scenic view!)
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.35), bodyMat);
    rearWall.position.set(cx, 2.1, cz - 1.7);
    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.35, 0.38), accentMat);
    rearStripe.position.set(cx, 1.8, cz - 1.7);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.32, 3.7), bodyMat);
    roof.position.set(cx, 3.35, cz);
    const roofAccent = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 3.74), accentMat);
    roofAccent.position.set(cx, 3.18, cz);
    // Corner pillars
    for (const px of [-1.25, 1.25]) {
      const pFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.18), darkMat);
      pFront.position.set(cx + px, 2.1, cz + 1.65);
      g.add(pFront);
    }
    // Interior pilot seats
    for (const sx of [-0.65, 0.65]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.55), darkMat);
      seat.position.set(cx + sx, 1.25, cz + 1.0);
      g.add(seat);
    }
    g.add(rearWall, rearStripe, roof, roofAccent);

    // Emergency strobe beacons on roof
    const strobeL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.32), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    strobeL.position.set(cx - 0.75, 3.6, cz + 1.3);
    const strobeR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.32), new THREE.MeshBasicMaterial({ color: isFire ? 0xfacc15 : 0x3b82f6 }));
    strobeR.position.set(cx + 0.75, 3.6, cz + 1.3);
    g.add(strobeL, strobeR);

    // Tail boom & vertical tail fin (-Z rear)
    const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 4.0), bodyMat);
    tailBoom.position.set(cx, 2.35, cz - 3.7);
    const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 4.0), accentMat);
    tailStripe.position.set(cx, 2.35, cz - 3.7);
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.65, 0.95), bodyMat);
    tailFin.position.set(cx, 2.95, cz - 5.5);
    g.add(tailBoom, tailStripe, tailFin);

    // Spinning Tail Rotor
    const tailRotor = new THREE.Group();
    tailRotor.position.set(cx + 0.25, 3.15, cz - 5.6);
    const tBlade1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.16), darkMat);
    const tBlade2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 1.35), darkMat);
    tailRotor.add(tBlade1, tBlade2);
    g.add(tailRotor);

    // Main Rotor Mast & Spinning 4-Blade Main Rotor
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.75, 8), darkMat);
    mast.position.set(cx, 3.85, cz);
    const mainRotor = new THREE.Group();
    mainRotor.position.set(cx, 4.22, cz);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.08, 0.28), darkMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 8.2), darkMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10), accentMat);
    mainRotor.add(blade1, blade2, hub);
    g.add(mast, mainRotor);

    g.userData.isHelicopter = true;
    g.userData.mainRotor = mainRotor;
    g.userData.tailRotor = tailRotor;
    this.scene.add(g);
    return g;
  }

  _buildElevatorCab(cfg) {
    if (cfg.kind === 'helicopter') return this._buildHelicopterMesh(cfg);
    const g = new THREE.Group();
    const w = cfg.maxX - cfg.minX;
    const d = cfg.maxZ - cfg.minZ;
    const cx = (cfg.minX + cfg.maxX) * 0.5;
    const cz = (cfg.minZ + cfg.maxZ) * 0.5;

    // Bright brushed silver cab floor (MeshLambertMaterial so it NEVER turns pitch-black in enclosed shafts!)
    const floorMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.24, d - 0.04), floorMat);
    floorMesh.position.set(cx, 0.88, cz);
    g.add(floorMesh);

    const trimMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const panelMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    // Place backPanel & LED bar strictly on the wall OPPOSITE doorFacing (0=N, 1=E, 2=S, 3=W) so it NEVER blocks the doorway!
    const df = cfg.doorFacing !== undefined ? (cfg.doorFacing & 3) : 2;
    if (df === 1 || df === 3) {
      const backX = df === 1 ? (cfg.minX + 0.08) : (cfg.maxX - 0.08);
      const ledX  = df === 1 ? (cfg.minX + 0.14) : (cfg.maxX - 0.14);
      const backPanel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.0, d - 0.08), panelMat);
      backPanel.position.set(backX, 2.5, cz);
      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, d - 0.4), ledMat);
      ledBar.position.set(ledX, 3.6, cz);
      const railGeo = new THREE.BoxGeometry(w - 0.3, 0.08, 0.08);
      const railN = new THREE.Mesh(railGeo, trimMat); railN.position.set(cx, 1.95, cfg.minZ + 0.1);
      const railS = new THREE.Mesh(railGeo, trimMat); railS.position.set(cx, 1.95, cfg.maxZ - 0.1);
      g.add(backPanel, ledBar, railN, railS);
    } else {
      const backZ = df === 0 ? (cfg.maxZ - 0.08) : (cfg.minZ + 0.08);
      const ledZ  = df === 0 ? (cfg.maxZ - 0.14) : (cfg.minZ + 0.14);
      const backPanel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 3.0, 0.08), panelMat);
      backPanel.position.set(cx, 2.5, backZ);
      const ledBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.12, 0.06), ledMat);
      ledBar.position.set(cx, 3.6, ledZ);
      const railGeo = new THREE.BoxGeometry(0.08, 0.08, d - 0.3);
      const railL = new THREE.Mesh(railGeo, trimMat); railL.position.set(cfg.minX + 0.1, 1.95, cz);
      const railR = new THREE.Mesh(railGeo, trimMat); railR.position.set(cfg.maxX - 0.1, 1.95, cz);
      g.add(backPanel, ledBar, railL, railR);
    }

    const ceilMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.14, d - 0.06), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
    ceilMesh.position.set(cx, 4.05, cz);
    g.add(ceilMesh);

    this.scene.add(g);
    return g;
  }

  clearElevators() {
    if (!this._elevators) this._elevators = new Map();
    for (const entry of this._elevators.values()) {
      if (entry.group) this.scene.remove(entry.group);
    }
    this._elevators.clear();
    this._activeElevId = null;
  }

  syncElevators(list) {
    this.clearElevators();
    if (!Array.isArray(list)) return;
    for (const st of list) {
      if (st && st.config) this.syncElevator(st);
    }
  }

  syncElevator(state) {
    if (!this._elevators) this._elevators = new Map();
    if (!state || !state.config) {
      this.clearElevators();
      return;
    }
    const id = state.id || state.config.id || 'default';
    const cfg = state.config;
    const cfgSig = `${cfg.minX},${cfg.maxX},${cfg.minZ},${cfg.maxZ}`;
    let entry = this._elevators.get(id);
    if (entry && entry.cfgSig !== cfgSig) {
      this.scene.remove(entry.group);
      entry = null;
    }
    if (!entry) {
      entry = {
        id,
        cfgSig,
        group: this._buildElevatorCab(cfg),
        state: null,
        currentY: state.targetY
      };
      this._elevators.set(id, entry);
    }
    entry.state = {
      ...state,
      id,
      receivedAt: performance.now()
    };
    if (!this._activeElevId) this._activeElevId = id;
    this._updateElevator(0);
  }

  _updateElevator(dt = 0.016) {
    if (!this._elevators || this._elevators.size === 0) return;
    const now = performance.now();
    for (const entry of this._elevators.values()) {
      const s = entry.state;
      if (!s || !entry.group) continue;
      let y = s.targetY;
      if (s.moving && s.durationMs > 0) {
        const elapsed = s.elapsedMs + (now - s.receivedAt);
        const t = Math.max(0, Math.min(1, elapsed / s.durationMs));
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        y = s.startY + (s.targetY - s.startY) * ease;
      }
      entry.currentY = y;
      entry.group.position.y = y;
      if (entry.group.userData?.isHelicopter) {
        const airborne = s.moving || s.floor > 1;
        const spinSpd = airborne ? 15.0 : 1.4;
        if (entry.group.userData.mainRotor) entry.group.userData.mainRotor.rotation.y += spinSpd * dt;
        if (entry.group.userData.tailRotor) entry.group.userData.tailRotor.rotation.x += (spinSpd * 1.4) * dt;
      }
    }
  }

  _getActiveElevEntry() {
    if (!this._elevators || this._elevators.size === 0) return null;
    if (this._activeElevId && this._elevators.has(this._activeElevId)) {
      return this._elevators.get(this._activeElevId);
    }
    return this._elevators.values().next().value || null;
  }

  getElevatorTopY() {
    const entry = this._getActiveElevEntry();
    if (!entry || !entry.state) return null;
    return (entry.currentY ?? entry.state.targetY) + 1.005;
  }

  isElevatorMoving() {
    const entry = this._getActiveElevEntry();
    return !!(entry && entry.state && entry.state.moving);
  }

  getElevatorState() {
    const entry = this._getActiveElevEntry();
    return entry?.state || null;
  }

  isInsideElevator(pos) {
    if (!this._elevators || this._elevators.size === 0) return false;
    for (const entry of this._elevators.values()) {
      const c = entry.state?.config;
      if (!c) continue;
      if (c.kind === 'helicopter') {
        const cy = entry.currentY ?? entry.state.targetY;
        if (pos.y < cy - 1.5 || pos.y > cy + 4.5) continue;
      }
      if (pos.x >= c.minX - 0.1 && pos.x <= c.maxX + 0.1 &&
          pos.z >= c.minZ - 0.1 && pos.z <= c.maxZ + 0.15) {
        this._activeElevId = entry.id;
        return true;
      }
    }
    return false;
  }

  isNearElevator(pos) {
    if (!this._elevators || this._elevators.size === 0) return false;
    for (const entry of this._elevators.values()) {
      const c = entry.state?.config;
      if (!c) continue;
      if (c.kind === 'helicopter') {
        const cy = entry.currentY ?? entry.state.targetY;
        if (pos.y < cy - 2.0 || pos.y > cy + 5.0) continue;
      }
      if (pos.x >= c.minX - 2.6 && pos.x <= c.maxX + 2.6 &&
          pos.z >= c.minZ - 2.6 && pos.z <= c.maxZ + 2.6) {
        this._activeElevId = entry.id;
        return true;
      }
    }
    return false;
  }

  // ---- Iconic Navy-Blue Freestanding Pylon Sign (1F Entrance, Photo 6!) ----
  syncCenterPylon(pylonData) {
    if (!pylonData) {
      if (this._pylonGroup) {
        this.scene.remove(this._pylonGroup);
        this._pylonGroup = null;
      }
      return;
    }
    if (this._pylonGroup) {
      this._pylonGroup.position.set(pylonData.x ?? -25.5, pylonData.y ?? 5.0, pylonData.z ?? 2.2);
      this._pylonGroup.rotation.y = pylonData.rotY || 0;
      return;
    }

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 1400;
    const ctx = c.getContext('2d');

    // Deep navy body background
    ctx.fillStyle = '#1b2a4a';
    ctx.fillRect(0, 0, 512, 1400);

    // Top circular white medallion ("행복플러스")
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(256, 175, 92, 0, Math.PI * 2);
    ctx.fill();
    // Colorful ribbon accent
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(278, 152, 22, 0.2, Math.PI * 1.4);
    ctx.stroke();
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(245, 160, 20, Math.PI * 0.9, Math.PI * 2.1);
    ctx.stroke();
    ctx.fillStyle = '#0f3b7a';
    ctx.font = 'bold 32px Pretendard, Malgun Gothic, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('행복플러스', 256, 202);

    // Rounded white directory board
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(42, 315, 428, 760, 26);
    ctx.fill();

    const drawBadge = (x, y, w, h, color, lines) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 14);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px Pretendard, Malgun Gothic, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const step = h / (lines.length + 1);
      lines.forEach((ln, i) => ctx.fillText(ln, x + w / 2, y + step * (i + 1)));
    };

    const drawDivider = (y) => {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, y);
      ctx.lineTo(448, y);
      ctx.stroke();
    };

    // 6F
    drawBadge(66, 355, 76, 95, '#1b7a78', ['6F']);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 20px Pretendard, Malgun Gothic, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('서울특별시', 162, 386);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px Pretendard, Malgun Gothic, sans-serif';
    ctx.fillText('장애인권익옹호기관', 162, 424);
    drawDivider(478);

    // 5F / 4F / 3F
    drawBadge(66, 505, 76, 155, '#5d7b3a', ['5F', '4F', '3F']);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 20px Pretendard, Malgun Gothic, sans-serif';
    ctx.fillText('서울특별시', 162, 562);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 31px Pretendard, Malgun Gothic, sans-serif';
    ctx.fillText('장애인일자리센터', 162, 604);
    drawDivider(690);

    // 2F
    drawBadge(66, 718, 76, 130, '#7c5295', ['2F']);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 27px Pretendard, Malgun Gothic, sans-serif';
    ctx.fillText('서울시그룹홈지원센터', 162, 748);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 17px Pretendard, Malgun Gothic, sans-serif';
    ctx.fillText('서울시장애인생산품판매시설', 162, 790);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 27px Pretendard, Malgun Gothic, sans-serif';
    ctx.fillText('경영지원센터', 162, 824);
    drawDivider(878);

    // 1F
    drawBadge(66, 908, 76, 118, '#d95b5b', ['1F']);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 20px Pretendard, Malgun Gothic, sans-serif';
    ctx.fillText('서울특별시  IL-RO(일로)', 162, 948);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 31px Pretendard, Malgun Gothic, sans-serif';
    ctx.fillText('장애인일자리센터', 162, 990);

    // Bottom footer on navy base
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(68, 1152, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(83, 1143, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Pretendard, Malgun Gothic, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('서울시립장애인행복플러스센터', 106, 1152);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const navyMat = new THREE.MeshLambertMaterial({ color: 0x1b2a4a });
    const faceMat = new THREE.MeshLambertMaterial({ map: tex });

    // BoxGeometry material order: +X, -X, +Y, -Y, +Z, -Z
    // Front face faces -X (toward entering player & street), back face faces +X
    const pylon = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 4.1, 1.42),
      [faceMat, faceMat, navyMat, navyMat, navyMat, navyMat]
    );
    pylon.position.set(0, 2.05, 0);

    // Sleek concrete base plinth
    const basePlinth = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.22, 1.58),
      new THREE.MeshLambertMaterial({ color: 0x475569 })
    );
    basePlinth.position.set(0, 0.11, 0);

    const group = new THREE.Group();
    group.add(pylon, basePlinth);
    group.position.set(pylonData.x ?? -25.5, pylonData.y ?? 5.0, pylonData.z ?? 2.2);
    group.rotation.y = pylonData.rotY || 0;
    this.scene.add(group);
    this._pylonGroup = group;
  }

  // ---- Seated Office Staff NPCs (e.g. 4F "야근하는 박부규" with round black glasses & dark clothes!) ----
  syncCenterNpcs(npcList) {
    while (this.npcGroup.children.length > 0) {
      this.npcGroup.remove(this.npcGroup.children[0]);
    }
    this._npcRigs = [];
    if (!Array.isArray(npcList) || npcList.length === 0) return;

    for (const npc of npcList) {
      const g = new THREE.Group();

      // Face canvas with crisp round black glasses!
      const fc = document.createElement('canvas');
      fc.width = 128; fc.height = 128;
      const ctx = fc.getContext('2d');
      ctx.fillStyle = npc.skinColor || '#f1c69c';
      ctx.fillRect(0, 0, 128, 128);
      // Dark hair bangs at top
      ctx.fillStyle = npc.hairColor || '#18181b';
      ctx.fillRect(0, 0, 128, 30);
      ctx.fillRect(0, 30, 16, 18);
      ctx.fillRect(112, 30, 16, 18);
      // Eyes
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(32, 56, 14, 14);
      ctx.fillRect(82, 56, 14, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(34, 58, 4, 4);
      ctx.fillRect(84, 58, 4, 4);
      // Round black glasses frames!
      if (npc.roundGlasses !== false) {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(39, 63, 21, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(89, 63, 21, 0, Math.PI * 2); ctx.stroke();
        // Bridge & temples
        ctx.fillStyle = '#09090b';
        ctx.fillRect(58, 59, 12, 6);
        ctx.fillRect(0, 59, 18, 6);
        ctx.fillRect(110, 59, 18, 6);
        // Subtle lens sheen
        ctx.fillStyle = 'rgba(186, 230, 253, 0.25)';
        ctx.beginPath(); ctx.arc(39, 63, 17, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(89, 63, 17, 0, Math.PI * 2); ctx.fill();
      }
      // Subtle determined smile
      ctx.fillStyle = '#7c4a32';
      ctx.fillRect(52, 98, 24, 5);

      const faceTex = new THREE.CanvasTexture(fc);
      faceTex.colorSpace = THREE.SRGBColorSpace;
      const skinMat = new THREE.MeshLambertMaterial({ color: npc.skinColor || '#f1c69c' });
      const hairMat = new THREE.MeshLambertMaterial({ color: npc.hairColor || '#18181b' });
      const faceMat = new THREE.MeshLambertMaterial({ map: faceTex });
      const shirtMat = new THREE.MeshLambertMaterial({ color: npc.shirtColor || '#1f2937' }); // dark clothes!
      const pantsMat = new THREE.MeshLambertMaterial({ color: npc.pantsColor || '#111827' });
      const shoeMat = new THREE.MeshLambertMaterial({ color: '#09090b' });

      const isStanding = npc.pose === 'standing';
      const yOff = isStanding ? 0.16 : 0;

      // Head (+Z is front face in local coords; we rotate group by rotY so +Z faces the PC monitor!)
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.46, 0.46),
        [hairMat, hairMat, hairMat, skinMat, faceMat, hairMat]
      );
      head.position.set(0, 1.32 + yOff, 0.02);
      g.add(head);

      // Torso (dark jacket/shirt)
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), shirtMat);
      torso.position.set(0, 0.80 + yOff, 0);
      g.add(torso);

      if (isStanding) {
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.62, 0.19), pantsMat);
        legL.position.set(-0.12, 0.36, 0);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.62, 0.19), pantsMat);
        legR.position.set(0.12, 0.36, 0);
        const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.10, 0.24), shoeMat);
        shoeL.position.set(-0.12, 0.05, 0.02);
        const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.10, 0.24), shoeMat);
        shoeR.position.set(0.12, 0.05, 0.02);
        g.add(legL, legR, shoeL, shoeR);
      } else {
        // Seated thighs extending forward (+Z) + bent lower legs
        const thighL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.44), pantsMat);
        thighL.position.set(-0.12, 0.54, 0.22);
        const thighR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.44), pantsMat);
        thighR.position.set(0.12, 0.54, 0.22);
        const shinL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.18), pantsMat);
        shinL.position.set(-0.12, 0.28, 0.38);
        const shinR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.18), pantsMat);
        shinR.position.set(0.12, 0.28, 0.38);
        const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.10, 0.24), shoeMat);
        shoeL.position.set(-0.12, 0.06, 0.41);
        const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.10, 0.24), shoeMat);
        shoeR.position.set(0.12, 0.06, 0.41);
        g.add(thighL, thighR, shinL, shinR, shoeL, shoeR);
      }

      // Left & right arms pivoted at shoulders
      const makeArm = (sx) => {
        const pivot = new THREE.Group();
        pivot.position.set(sx, 1.04 + yOff, 0.02);
        const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), shirtMat);
        sleeve.position.set(0, -0.18, 0);
        const hand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.15), skinMat);
        hand.position.set(0, -0.44, 0);
        pivot.add(sleeve, hand);
        pivot.rotation.x = isStanding ? 0 : -1.15;
        return pivot;
      };
      const leftArm = makeArm(-0.31);
      const rightArm = makeArm(0.31);
      g.add(leftArm, rightArm);

      // Floating name tag above staff member
      if (npc.name) {
        const tag = makeBillboardSprite(String(npc.name).split('\n'), 'rgba(15, 23, 42, 0.85)', '#38bdf8', '#f8fafc', 1.65, 0.50);
        tag.position.set(0, 1.88 + yOff, 0);
        tag.raycast = () => {};
        g.add(tag);
      }

      // Tag meshes for raycast right-click editing!
      g.traverse((obj) => { obj.userData = { npcId: npc.id, npcData: npc }; });

      // Position & rotate
      const f = Number(npc.facing ?? 0) & 3;
      const rotMap = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];
      g.rotation.y = rotMap[f];
      g.position.set(npc.x + 0.5, npc.y, npc.z + 0.5);
      this.npcGroup.add(g);
      this._npcRigs.push({ group: g, head, leftArm, rightArm, pose: npc.pose || 'seated', npc });
    }
  }

  raycastNpcs(origin, direction, maxDist = 5.5) {
    if (this.npcGroup.children.length === 0) return null;
    const meshes = [];
    this.npcGroup.traverse((obj) => {
      if (obj.isMesh && obj.userData?.npcId) meshes.push(obj);
    });
    if (meshes.length === 0) return null;
    if (!this._npcRaycaster) this._npcRaycaster = new THREE.Raycaster();
    this._npcRaycaster.set(origin, direction);
    this._npcRaycaster.near = 0.1;
    this._npcRaycaster.far = maxDist;
    const hits = this._npcRaycaster.intersectObjects(meshes, false);
    for (const h of hits) {
      if (h.object?.userData?.npcId) {
        return { npcId: h.object.userData.npcId, npc: h.object.userData.npcData, point: h.point };
      }
    }
    return null;
  }

  // ---- Mock Fire Evacuation Drill: Panicked Evacuating NPC Crowds (X_X / TㅁT / >ㅁ<) ----
  _makePanicFaceTexture(style, skinColor, hairColor) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = skinColor;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = hairColor;
    ctx.fillRect(0, 0, 128, 28);
    ctx.fillRect(0, 28, 14, 16);
    ctx.fillRect(114, 28, 14, 16);

    // Blue anime sweat drop on temple
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(102, 34, 10, 16);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(105, 37, 4, 6);

    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#0f172a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';

    if (style === 0) {
      // X_X panicked face!
      for (const cx of [38, 90]) {
        ctx.beginPath(); ctx.moveTo(cx - 12, 48); ctx.lineTo(cx + 12, 72); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + 12, 48); ctx.lineTo(cx - 12, 72); ctx.stroke();
      }
      // Wavy shocked mouth (_)
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(46, 92, 36, 12);
      ctx.strokeRect(46, 92, 36, 12);
    } else if (style === 1) {
      // TㅁT crying panicked face!
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(32, 62, 12, 34); // left tear stream
      ctx.fillRect(84, 62, 12, 34); // right tear stream
      ctx.fillStyle = '#0f172a';
      // T eyes
      ctx.fillRect(22, 50, 32, 8); ctx.fillRect(34, 54, 8, 20);
      ctx.fillRect(74, 50, 32, 8); ctx.fillRect(86, 54, 8, 20);
      // Square shouting ㅁ mouth!
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(48, 86, 32, 24);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.strokeRect(48, 86, 32, 24);
    } else {
      // >ㅁ< squeezed panic face!
      ctx.beginPath(); ctx.moveTo(24, 48); ctx.lineTo(48, 60); ctx.lineTo(24, 72); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(104, 48); ctx.lineTo(80, 60); ctx.lineTo(104, 72); ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(48, 86, 32, 24);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.strokeRect(48, 86, 32, 24);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  startFireDrill(seed = Date.now(), sandboxOrigin = null) {
    this.stopFireDrill();
    let s = (Number(seed) || 12345) >>> 0;
    const rand = () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const skins = ['#f5cfa0', '#f1c69c', '#ecc092', '#f7d5b0', '#e5b887'];
    const hairs = ['#18181b', '#3b2416', '#451a03', '#334155', '#78350f'];
    const shirts = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#334155', '#f8fafc'];
    const pants = ['#1e293b', '#334155', '#1e3a8a', '#3f3f46', '#111827'];
    const linesHigh = ['불이야!! X_X', '계단으로 대피! TㅁT', '2층 후문으로!!', '으아악!! >ㅁ<', '엘리베이터 금지!'];
    const lines1F = ['불이야!! X_X', '1층 정문으로!!', '으아악 TㅁT', '빨리 대피해요!'];

    const floorY = (f) => 5 + (f - 1) * 6; // standing Y on floor f (1..7)

    for (let f = 1; f <= 7; f++) {
      const count = f === 7 ? 5 : 8;
      for (let i = 0; i < count; i++) {
        const skinCol = pick(skins);
        const hairCol = pick(hairs);
        const shirtCol = pick(shirts);
        const pantsCol = pick(pants);
        const faceStyle = Math.floor(rand() * 3); // 0: X_X, 1: TㅁT, 2: >ㅁ<

        const g = new THREE.Group();
        const faceTex = this._makePanicFaceTexture(faceStyle, skinCol, hairCol);
        const skinMat = new THREE.MeshLambertMaterial({ color: skinCol });
        const hairMat = new THREE.MeshLambertMaterial({ color: hairCol });
        const faceMat = new THREE.MeshLambertMaterial({ map: faceTex });
        const shirtMat = new THREE.MeshLambertMaterial({ color: shirtCol });
        const pantsMat = new THREE.MeshLambertMaterial({ color: pantsCol });

        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.46, 0.46),
          [hairMat, hairMat, hairMat, skinMat, faceMat, hairMat]
        );
        head.position.set(0, 1.48, 0);
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.24), shirtMat);
        torso.position.set(0, 0.96, 0);
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.18), pantsMat);
        legL.position.set(-0.12, 0.34, 0);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.18), pantsMat);
        legR.position.set(0.12, 0.34, 0);
        const armL = new THREE.Group();
        armL.position.set(-0.31, 1.18, 0);
        const armLM = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.48, 0.15), shirtMat);
        armLM.position.set(0, -0.22, 0);
        armL.add(armLM);
        const armR = new THREE.Group();
        armR.position.set(0.31, 1.18, 0);
        const armRM = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.48, 0.15), shirtMat);
        armRM.position.set(0, -0.22, 0);
        armR.add(armRM);

        const bubble = makeBillboardSprite(
          [pick(f === 1 ? lines1F : linesHigh)],
          'rgba(127, 29, 29, 0.88)', '#f87171', '#fef08a', 1.55, 0.44
        );
        bubble.position.set(0, 2.08, 0);
        bubble.raycast = () => {};
        g.add(head, torso, legL, legR, armL, armR, bubble);

        // Build exact architectural evacuation path!
        const yStart = floorY(f);
        const startX = f === 7 ? (-14 + rand() * 16) : (-14 + rand() * 28);
        const startZ = f === 7 ? (0 + rand() * 6) : (-3 + rand() * 9);
        const jitter = (rand() - 0.5) * 0.6;
        const pts = [{ x: startX, y: yStart, z: startZ }];

        if (f === 1) {
          // 1F: run to hallway/stairwell corridor -> straight out 1F Main Entrance (-21, 5, -4) -> 1F Front Plaza!
          pts.push({ x: -11 + jitter, y: 5, z: -3.5 + jitter * 0.5 });
          pts.push({ x: -18, y: 5, z: -4.0 + jitter * 0.4 });
          pts.push({ x: -22.5, y: 5, z: -4.0 + jitter * 0.4 });
          pts.push({ x: -25.5 - rand() * 7.5, y: 5, z: -6.5 + rand() * 8.5 });
        } else {
          // 2F..7F: run to stairwell -> walk DOWN real 3D stairs to 2F -> exit 2F Rear Door (20.5, 11, -7.5) -> 2F Rear Yard!
          if (f === 7) {
            pts.push({ x: -8 + jitter * 0.4, y: yStart, z: -2.0 });
            pts.push({ x: -10.5, y: yStart, z: -6.5 });
          } else {
            pts.push({ x: -11 + jitter * 0.4, y: yStart, z: -3.5 });
            pts.push({ x: -11, y: yStart, z: -6.5 });
          }
          for (let cur = f; cur > 2; cur--) {
            const yc = floorY(cur);
            pts.push({ x: -10.5, y: yc, z: -8.5 });
            pts.push({ x: -5.5,  y: yc - 3, z: -8.5 });
            pts.push({ x: -5.5,  y: yc - 3, z: -6.5 });
            pts.push({ x: -10.5, y: yc - 6, z: -6.5 });
          }
          // Arrived at 2F (y = 11): exit stairwell -> East corridor -> 2F Rear Exit -> Rear Parking Yard!
          pts.push({ x: -11, y: 11, z: -3.5 + jitter * 0.4 });
          pts.push({ x: 4,   y: 11, z: -3.5 + jitter * 0.4 });
          pts.push({ x: 18,  y: 11, z: -3.5 + jitter * 0.4 });
          pts.push({ x: 18.5, y: 11, z: -7.5 + jitter * 0.3 });
          pts.push({ x: 22.0, y: 11, z: -7.5 + jitter * 0.3 });
          pts.push({ x: 24.5 + rand() * 9.5, y: 11, z: -10.0 + rand() * 7.5 });
        }

        if (sandboxOrigin) {
          for (let pi = 0; pi < pts.length; pi++) {
            pts[pi] = {
              x: sandboxOrigin.x - pts[pi].x,
              y: sandboxOrigin.y + (pts[pi].y - 4),
              z: sandboxOrigin.z - pts[pi].z
            };
          }
        }

        g.position.set(pts[0].x, pts[0].y, pts[0].z);
        this.evacGroup.add(g);
        this._evacuees.push({
          group: g, legL, legR, armL, armR, bubble,
          pts, idx: 1,
          speed: 2.6 + rand() * 1.2,
          delay: (i < Math.ceil(count / 2)) ? (rand() * 2.0) : (5.0 + rand() * 7.5),
          phase: rand() * 6.28,
          done: false
        });
      }
    }
  }

  stopFireDrill() {
    while (this.evacGroup.children.length > 0) {
      this.evacGroup.remove(this.evacGroup.children[0]);
    }
    this._evacuees = [];
  }

  _updateEvacuees(dt) {
    if (this._evacuees.length === 0) return;
    for (const ev of this._evacuees) {
      if (ev.delay > 0) {
        ev.delay -= dt;
        ev.phase += dt * 10;
        ev.armL.rotation.x = -2.4 + Math.sin(ev.phase) * 0.35;
        ev.armR.rotation.x = -2.4 - Math.sin(ev.phase) * 0.35;
        continue;
      }
      if (ev.done) {
        ev.phase += dt * 3;
        ev.legL.rotation.x *= 0.85;
        ev.legR.rotation.x *= 0.85;
        ev.armL.rotation.x = Math.sin(ev.phase) * 0.12;
        ev.armR.rotation.x = -Math.sin(ev.phase) * 0.12;
        continue;
      }
      const target = ev.pts[ev.idx];
      if (!target) { ev.done = true; continue; }
      const p = ev.group.position;
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const dz = target.z - p.z;
      const dist = Math.hypot(dx, dy, dz);
      const step = ev.speed * dt;
      if (dist <= step + 0.05) {
        p.set(target.x, target.y, target.z);
        ev.idx++;
        if (ev.idx >= ev.pts.length) ev.done = true;
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
        p.z += (dz / dist) * step;
        if (Math.hypot(dx, dz) > 0.05) {
          ev.group.rotation.y = Math.atan2(dx, dz);
        }
      }
      // Panicked running legs + raised waving arms!
      ev.phase += dt * 15;
      ev.legL.rotation.x = Math.sin(ev.phase) * 0.72;
      ev.legR.rotation.x = -Math.sin(ev.phase) * 0.72;
      ev.armL.rotation.x = -2.55 + Math.sin(ev.phase * 1.3) * 0.42;
      ev.armR.rotation.x = -2.55 - Math.sin(ev.phase * 1.3) * 0.42;
    }
  }

  // ---- 3D Voxel Train & Multi-Car Consist Renderer (Classic Steam + Seoul Subway Lines!) ----
  _buildTrainUnitMesh(isEngine, trainId, unitIndex, lineId = 'classic', lineColor = '#dc2626') {
    const g = new THREE.Group();
    g.userData = { trainId, isEngine, unitIndex };

    const wheelMat = new THREE.MeshLambertMaterial({ color: '#0f172a' });
    const rimMat = new THREE.MeshLambertMaterial({ color: '#94a3b8' });
    const chassisMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });
    const glassMat = new THREE.MeshLambertMaterial({ color: '#bae6fd' });

    // Undercarriage & 4 steel wheels
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.90), chassisMat);
    chassis.position.set(0, 0.18, 0);
    g.add(chassis);
    for (const wx of [-0.36, 0.36]) {
      for (const wz of [-0.28, 0.28]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.20, 0.20), wheelMat);
        w.position.set(wx, 0.10, wz);
        const hub = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.08), rimMat);
        hub.position.set(wx, 0.10, wz);
        g.add(w, hub);
      }
    }

    const isMetro = lineId && lineId !== 'classic';
    if (isMetro) {
      // Sleek Seoul Metro Electric Train (stainless silver body + vivid official subway line color band!)
      const silverMat = new THREE.MeshLambertMaterial({ color: '#e2e8f0' });
      const lineMat = new THREE.MeshLambertMaterial({ color: lineColor || '#00A84D' });
      const darkWinMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });
      const roofMat = new THREE.MeshLambertMaterial({ color: '#475569' });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.68, 0.90), silverMat);
      body.position.set(0, 0.58, 0);
      // Wide signature Seoul subway color stripe along both sides & front/back
      const midBand = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.22, 0.92), lineMat);
      midBand.position.set(0, 0.44, 0);
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.09, 0.92), lineMat);
      topTrim.position.set(0, 0.88, 0);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.88), roofMat);
      roof.position.set(0, 0.95, 0);
      const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.22, 0.28), glassMat);
      win1.position.set(0, 0.70, 0.22);
      const win2 = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.22, 0.28), glassMat);
      win2.position.set(0, 0.70, -0.22);
      g.add(body, midBand, topTrim, roof, win1, win2);

      if (isEngine) {
        // Sleek metro front windshield + glowing destination sign + headlights + night PointLight!
        const frontFace = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.06), darkWinMat);
        frontFace.position.set(0, 0.68, 0.45);
        const frontStripe = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.14, 0.07), lineMat);
        frontStripe.position.set(0, 0.42, 0.45);
        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.07), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
        hlL.position.set(-0.22, 0.34, 0.46);
        const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.07), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
        hlR.position.set(0.22, 0.34, 0.46);
        const halo = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.16, 0.04),
          new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.38, depthWrite: false })
        );
        halo.position.set(0, 0.34, 0.49);
        const headLightSrc = new THREE.PointLight(0xfff1a8, 3.4, 16, 1.35);
        headLightSrc.position.set(0, 0.75, 1.45);
        g.add(frontFace, frontStripe, hlL, hlR, halo, headLightSrc);
      }
    } else if (isEngine) {
      // Classic bright red & dark-navy steam locomotive (+Z is forward!)
      const redMat = new THREE.MeshLambertMaterial({ color: '#dc2626' });
      const darkRedMat = new THREE.MeshLambertMaterial({ color: '#991b1b' });
      const goldMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

      const boiler = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.54), redMat);
      boiler.position.set(0, 0.50, 0.18);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.74, 0.44), darkRedMat);
      cab.position.set(0, 0.62, -0.24);
      const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.50), chassisMat);
      cabRoof.position.set(0, 1.01, -0.24);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.26, 0.26), glassMat);
      win.position.set(0, 0.72, -0.24);
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.34, 0.20), chassisMat);
      chimney.position.set(0, 0.90, 0.28);
      const headlight = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.20, 0.08),
        new THREE.MeshBasicMaterial({ color: '#fef9c3' })
      );
      headlight.position.set(0, 0.52, 0.46);
      // Soft glowing headlight halo + real warm PointLight illuminating tracks ahead at night!
      const halo = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.30, 0.06),
        new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.45, depthWrite: false })
      );
      halo.position.set(0, 0.52, 0.50);
      const headLightSrc = new THREE.PointLight(0xfff1a8, 3.4, 16, 1.35);
      headLightSrc.position.set(0, 0.75, 1.45);
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.10), goldMat);
      bumper.position.set(0, 0.20, 0.48);
      g.add(boiler, cab, cabRoof, win, chimney, headlight, halo, headLightSrc, bumper);
    } else {
      // Cozy blue & white passenger railcar
      const blueMat = new THREE.MeshLambertMaterial({ color: '#2563eb' });
      const stripeMat = new THREE.MeshLambertMaterial({ color: '#f8fafc' });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 0.88), blueMat);
      body.position.set(0, 0.56, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.10, 0.90), stripeMat);
      stripe.position.set(0, 0.38, 0);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.08, 0.92), chassisMat);
      roof.position.set(0, 0.92, 0);
      const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 0.26), glassMat);
      win1.position.set(0, 0.64, 0.22);
      const win2 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 0.26), glassMat);
      win2.position.set(0, 0.64, -0.22);
      g.add(body, stripe, roof, win1, win2);
    }

    // Tag all child meshes for easy raycast lookup
    g.traverse((obj) => { obj.userData = { trainId, isEngine, unitIndex }; });
    return g;
  }

  syncTrains(trainsList) {
    const incoming = new Set();
    for (const t of trainsList || []) {
      incoming.add(t.id);
      let rec = this._trainMeshes.get(t.id);
      const lineId = t.lineId || 'classic';
      const lineColor = t.lineColor || '#dc2626';
      if (!rec || rec.unitMeshes.length !== t.units.length || rec.lineId !== lineId) {
        if (rec) this.trainGroup.remove(rec.group);
        const group = new THREE.Group();
        const unitMeshes = [];
        for (let i = 0; i < t.units.length; i++) {
          const u = t.units[i];
          const m = this._buildTrainUnitMesh(u.isEngine, t.id, i, lineId, lineColor);
          m.position.set(u.x, u.y, u.z);
          m.rotation.y = u.yaw || 0;
          group.add(m);
          unitMeshes.push(m);
        }
        this.trainGroup.add(group);
        rec = { group, unitMeshes, targetUnits: t.units, moving: t.moving, lineId, lineColor, lineName: t.lineName || '기본 증기' };
        this._trainMeshes.set(t.id, rec);
      } else {
        rec.targetUnits = t.units;
        rec.moving = t.moving;
        rec.lineName = t.lineName || rec.lineName;
      }
    }
    for (const [id, rec] of [...this._trainMeshes.entries()]) {
      if (!incoming.has(id)) {
        this.trainGroup.remove(rec.group);
        this._trainMeshes.delete(id);
      }
    }
  }

  spawnTrainSteam(x, y, z, count = 6) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.85, depthWrite: false });
      const m = new THREE.Mesh(this._sparkGeo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.25, y + 1.15, z + (Math.random() - 0.5) * 0.25);
      m.scale.setScalar(1.1 + Math.random() * 0.8);
      this.scene.add(m);
      this._trainSteams.push({
        mesh: m, mat,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 1.4 + Math.random() * 1.1,
        vz: (Math.random() - 0.5) * 0.6,
        life: 0.75 + Math.random() * 0.45
      });
    }
  }

  _updateTrains(dt) {
    const lerp = Math.min(1, dt * 14);
    for (const rec of this._trainMeshes.values()) {
      for (let i = 0; i < rec.unitMeshes.length; i++) {
        const m = rec.unitMeshes[i];
        const t = rec.targetUnits[i];
        if (!t) continue;
        const prevX = m.position.x, prevY = m.position.y, prevZ = m.position.z;
        m.position.x += (t.x - m.position.x) * lerp;
        m.position.y += (t.y - m.position.y) * lerp;
        m.position.z += (t.z - m.position.z) * lerp;
        m.userData.frameDx = m.position.x - prevX;
        m.userData.frameDy = m.position.y - prevY;
        m.userData.frameDz = m.position.z - prevZ;
        // Shortest-angle yaw interpolation + smooth slope pitch tilt!
        let dyaw = (t.yaw || 0) - m.rotation.y;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        m.rotation.y += dyaw * Math.min(1, dt * 12);
        const targetPitch = t.pitch || 0;
        m.rotation.x += (targetPitch - m.rotation.x) * Math.min(1, dt * 10);
      }
      // Subtle chimney puff while moving
      if (rec.moving && rec.unitMeshes[0] && Math.random() < dt * 4.5) {
        const p = rec.unitMeshes[0].position;
        this.spawnTrainSteam(p.x, p.y, p.z, 1);
      }
    }
    for (let i = this._trainSteams.length - 1; i >= 0; i--) {
      const s = this._trainSteams[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mat.dispose();
        this._trainSteams.splice(i, 1);
      } else {
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.scale.addScalar(dt * 1.2);
        s.mat.opacity = Math.max(0, s.life * 0.9);
      }
    }
  }

  // Solid Train Physics: lets players jump on & ride moving locomotives/cars, and prevents clipping through sides!
  applyTrainPhysics(playerPos, playerVel, flyMode) {
    if (flyMode || this._trainMeshes.size === 0) return false;
    let riding = false;
    for (const rec of this._trainMeshes.values()) {
      for (const m of rec.unitMeshes) {
        const ux = m.position.x, uy = m.position.y, uz = m.position.z;
        const dx = playerPos.x - ux;
        const dz = playerPos.z - uz;
        const topY = uy + 0.96;
        // 1. Standing / riding on top of the locomotive or passenger car!
        if (Math.abs(dx) < 0.62 && Math.abs(dz) < 0.62 && playerPos.y >= topY - 0.42 && playerPos.y <= topY + 0.32 && playerVel.y <= 0.6) {
          playerPos.x += (m.userData.frameDx || 0);
          playerPos.z += (m.userData.frameDz || 0);
          playerPos.y = topY;
          playerVel.y = 0;
          riding = true;
          continue;
        }
        // 2. Solid body collision on the ground -> gently push player outward!
        if (Math.abs(dx) < 0.68 && Math.abs(dz) < 0.68 && playerPos.y >= uy - 0.25 && playerPos.y < topY - 0.42) {
          const dist = Math.max(0.05, Math.hypot(dx, dz));
          const push = (0.70 - dist);
          if (push > 0) {
            playerPos.x += (dx / dist) * push;
            playerPos.z += (dz / dist) * push;
          }
        }
      }
    }
    return riding;
  }

  getNearestTrain(playerPos, maxDist = 6.5) {
    if (!playerPos || this._trainMeshes.size === 0) return null;
    let best = null;
    let bestDistSq = maxDist * maxDist;
    for (const [trainId, rec] of this._trainMeshes.entries()) {
      for (let i = 0; i < rec.unitMeshes.length; i++) {
        const p = rec.unitMeshes[i].position;
        const dx = playerPos.x - p.x;
        const dy = (playerPos.y + 0.5) - (p.y + 0.5);
        const dz = playerPos.z - p.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          best = {
            trainId,
            unitCount: rec.unitMeshes.length,
            carCount: Math.max(0, rec.unitMeshes.length - 1),
            moving: !!rec.moving,
            lineId: rec.lineId || 'classic',
            lineColor: rec.lineColor || '#dc2626',
            lineName: rec.lineName || '기본 증기',
            dist: Math.sqrt(dSq)
          };
        }
      }
    }
    return best;
  }

  getTrainUnitPose(trainId, unitIndex) {
    const rec = this._trainMeshes.get(trainId);
    if (!rec) return null;
    const idx = Math.max(0, Math.min(rec.unitMeshes.length - 1, Number(unitIndex) || 0));
    const m = rec.unitMeshes[idx];
    if (!m) return null;
    return {
      x: m.position.x,
      y: m.position.y,
      z: m.position.z,
      yaw: m.rotation.y,
      moving: !!rec.moving,
      lineId: rec.lineId || 'classic',
      lineColor: rec.lineColor || '#dc2626',
      lineName: rec.lineName || '기본 증기',
      unitCount: rec.unitMeshes.length
    };
  }

  raycastTrains(origin, direction, maxDist = 6.0, ridingUnit = null) {
    if (this.trainGroup.children.length === 0) return null;
    if (!this._trainRaycaster) this._trainRaycaster = new THREE.Raycaster();
    this._trainRaycaster.set(origin, direction);
    this._trainRaycaster.near = 0.1;
    this._trainRaycaster.far = maxDist;
    const hits = this._trainRaycaster.intersectObjects(this.trainGroup.children, true);
    let fallback = null;
    for (const h of hits) {
      const ud = h.object?.userData;
      if (!ud?.trainId) continue;
      // When seated inside a passenger car, prefer hitting the locomotive or another car ahead over our own car!
      if (ridingUnit && ud.trainId === ridingUnit.trainId && ud.unitIndex === ridingUnit.unitIndex) {
        if (!fallback) fallback = { ...ud, point: h.point };
        continue;
      }
      return { ...ud, point: h.point };
    }
    return fallback;
  }
}

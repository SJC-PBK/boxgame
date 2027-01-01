import * as THREE from '../vendor/three/three.module.min.js';

// Lightweight 3D Event Renderer:
// - Golden Sky Treasure Chests (spinning with light pillar)
// - 6 Seoul Landmark Stamp Tour Checkpoints
// - Underwater Glowing Pearl Clams
// - Celebration Fireworks Particles
export class EventRenderer {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.treasures = new Map();
    this.pearls = new Map();
    this.stamps = new Map();
    this.fireworks = [];
    this.collectedStamps = new Set();
    this.raycaster = new THREE.Raycaster();
    this.phase = 0;

    // Shared geometries & materials for ultra-low GPU overhead
    this._boxGeo = new THREE.BoxGeometry(0.72, 0.56, 0.58);
    this._lidGeo = new THREE.BoxGeometry(0.76, 0.14, 0.62);
    this._beamGeo = new THREE.BoxGeometry(0.14, 8.0, 0.14);
    this._clamGeo = new THREE.BoxGeometry(0.56, 0.24, 0.52);
    this._pearlGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    this._stampPostGeo = new THREE.BoxGeometry(0.26, 1.35, 0.26);
    this._stampGemGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
    this._sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);

    this._goldMat = new THREE.MeshLambertMaterial({ color: '#f59e0b' });
    this._goldBrightMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    this._beamMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.28, depthWrite: false });
    this._clamMat = new THREE.MeshLambertMaterial({ color: '#f472b6' });
    this._pearlMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    this._postMat = new THREE.MeshLambertMaterial({ color: '#334155' });
    this._stampTodoMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    this._stampDoneMat = new THREE.MeshBasicMaterial({ color: '#4ade80' });
  }

  _makeTreasureMesh(tr) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(this._boxGeo, this._goldMat);
    box.position.y = 0.4;
    const lid = new THREE.Mesh(this._lidGeo, this._goldBrightMat);
    lid.position.y = 0.72;
    const beam = new THREE.Mesh(this._beamGeo, this._beamMat);
    beam.position.y = 4.3;
    beam.raycast = () => {};
    g.add(box, lid, beam);
    g.position.set(tr.x, tr.y, tr.z);
    g.traverse((c) => { c.userData.eventKind = 'treasure'; c.userData.eventId = tr.id; });
    return g;
  }

  _makePearlMesh(p) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(this._clamGeo, this._clamMat);
    shell.position.y = 0.16;
    const pearl = new THREE.Mesh(this._pearlGeo, this._pearlMat);
    pearl.position.y = 0.36;
    g.add(shell, pearl);
    g.position.set(p.x, p.y, p.z);
    g.traverse((c) => { c.userData.eventKind = 'pearl'; c.userData.eventId = p.id; });
    return g;
  }

  _makeStampMesh(s) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(this._stampPostGeo, this._postMat);
    post.position.y = 0.68;
    const gem = new THREE.Mesh(this._stampGemGeo, this.collectedStamps.has(s.id) ? this._stampDoneMat : this._stampTodoMat);
    gem.position.y = 1.68;
    g.add(post, gem);
    g.position.set(s.x + 0.5, s.y, s.z + 0.5);
    g.userData.gem = gem;
    g.traverse((c) => { c.userData.eventKind = 'stamp'; c.userData.eventId = s.id; });
    return g;
  }

  syncState(state) {
    if (!state) return;
    // Treasures
    const seenTr = new Set();
    for (const tr of state.treasures || []) {
      seenTr.add(tr.id);
      if (!this.treasures.has(tr.id)) {
        const m = this._makeTreasureMesh(tr);
        this.group.add(m);
        this.treasures.set(tr.id, { data: tr, mesh: m });
      }
    }
    for (const [id, rec] of this.treasures.entries()) {
      if (!seenTr.has(id)) { this.group.remove(rec.mesh); this.treasures.delete(id); }
    }

    // Underwater Pearls
    const seenP = new Set();
    for (const p of state.pearls || []) {
      seenP.add(p.id);
      if (!this.pearls.has(p.id)) {
        const m = this._makePearlMesh(p);
        this.group.add(m);
        this.pearls.set(p.id, { data: p, mesh: m });
      }
    }
    for (const [id, rec] of this.pearls.entries()) {
      if (!seenP.has(id)) { this.group.remove(rec.mesh); this.pearls.delete(id); }
    }

    // 6 Landmark Stamp Checkpoints
    const seenS = new Set();
    for (const s of state.stamps || []) {
      seenS.add(s.id);
      if (!this.stamps.has(s.id)) {
        const m = this._makeStampMesh(s);
        this.group.add(m);
        this.stamps.set(s.id, { data: s, mesh: m });
      }
    }
    for (const [id, rec] of this.stamps.entries()) {
      if (!seenS.has(id)) { this.group.remove(rec.mesh); this.stamps.delete(id); }
    }
  }

  setCollectedStamps(stampIds) {
    this.collectedStamps = new Set(stampIds || []);
    for (const [id, rec] of this.stamps.entries()) {
      if (rec.mesh.userData.gem) {
        rec.mesh.userData.gem.material = this.collectedStamps.has(id) ? this._stampDoneMat : this._stampTodoMat;
      }
    }
  }

  spawnFireworks(x, y, z) {
    const colors = [0xfef08a, 0xf472b6, 0x38bdf8, 0x4ade80, 0xc084fc, 0xfb923c];
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length] });
      const m = new THREE.Mesh(this._sparkGeo, mat);
      m.position.set(x, y + 1.2, z);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 4.5;
      this.group.add(m);
      this.fireworks.push({
        mesh: m, mat,
        vx: Math.cos(a) * spd,
        vy: 3.5 + Math.random() * 4.5,
        vz: Math.sin(a) * spd,
        life: 0.9 + Math.random() * 0.5
      });
    }
  }

  raycast(origin, direction, maxDist = 5.5) {
    const roots = [];
    for (const r of this.treasures.values()) roots.push(r.mesh);
    for (const r of this.pearls.values()) roots.push(r.mesh);
    for (const r of this.stamps.values()) roots.push(r.mesh);
    if (roots.length === 0) return null;
    this.raycaster.set(origin, direction);
    this.raycaster.far = maxDist;
    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length === 0) return null;
    const ud = hits[0].object.userData;
    if (!ud.eventKind) return null;
    return { kind: ud.eventKind, id: ud.eventId, point: hits[0].point };
  }

  clear() {
    for (const r of this.treasures.values()) this.group.remove(r.mesh);
    for (const r of this.pearls.values()) this.group.remove(r.mesh);
    for (const r of this.stamps.values()) this.group.remove(r.mesh);
    for (const fw of this.fireworks) { this.group.remove(fw.mesh); fw.mat.dispose(); }
    this.treasures.clear();
    this.pearls.clear();
    this.stamps.clear();
    this.fireworks = [];
  }

  update(dt) {
    this.phase += dt * 2.2;
    for (const r of this.treasures.values()) {
      r.mesh.rotation.y = this.phase;
      r.mesh.position.y = r.data.y + Math.sin(this.phase * 1.4) * 0.14;
    }
    for (const r of this.pearls.values()) {
      r.mesh.rotation.y = this.phase * 0.6;
      r.mesh.position.y = r.data.y + Math.sin(this.phase * 1.2) * 0.08;
    }
    for (const r of this.stamps.values()) {
      if (r.mesh.userData.gem) {
        r.mesh.userData.gem.rotation.y = this.phase * 1.2;
        r.mesh.userData.gem.position.y = 1.68 + Math.sin(this.phase * 1.5) * 0.12;
      }
    }
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.life -= dt;
      if (fw.life <= 0) {
        this.group.remove(fw.mesh);
        fw.mat.dispose();
        this.fireworks.splice(i, 1);
        continue;
      }
      fw.vy -= 9.5 * dt;
      fw.mesh.position.x += fw.vx * dt;
      fw.mesh.position.y += fw.vy * dt;
      fw.mesh.position.z += fw.vz * dt;
      fw.mesh.scale.setScalar(Math.max(0.1, fw.life));
    }
  }
}

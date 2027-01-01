import * as THREE from '../vendor/three/three.module.min.js';
import { getBaseBlock } from '../shared/terrainGen.js';

const CHUNK_SIZE = 16;
const MAX_LIGHT_LEVEL = 10;
const LIGHT_PROPS = {
  lamp:            { level: 10, r: 1.22, g: 1.02, b: 0.72 },
  redstone_lamp_on:{ level: 10, r: 1.25, g: 1.12, b: 0.82 },
  torch:           { level: 10, r: 1.25, g: 0.92, b: 0.54 },
  portal:          { level: 9,  r: 0.85, g: 0.45, b: 1.18 },
  furnace:         { level: 8,  r: 1.15, g: 0.62, b: 0.28 },
  jumppad:         { level: 6,  r: 0.32, g: 0.96, b: 1.08 },
  lever_on:        { level: 4,  r: 1.15, g: 0.28, b: 0.28 }
};
const LIGHT_FALLOFF = new Float32Array(MAX_LIGHT_LEVEL + 1);
for (let i = 1; i <= MAX_LIGHT_LEVEL; i++) {
  LIGHT_FALLOFF[i] = Math.pow(i / MAX_LIGHT_LEVEL, 1.18);
}
const DIRS_6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const FACES = [
  { dir: [1, 0, 0],  faceKind: 'side',   corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], faceKind: 'side',   corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 1, 0],  faceKind: 'top',    corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], faceKind: 'bottom', corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, 1],  faceKind: 'side',   corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { dir: [0, 0, -1], faceKind: 'side',   corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] }
];

const UVS = [[0, 0], [1, 0], [1, 1], [0, 1]];

export class WorldRenderer {
  constructor(scene, textures, catalog, bounds) {
    this.scene = scene;
    this.textures = textures;
    this.catalog = catalog;
    this.bounds = bounds;

    this.sizeX = bounds.maxX - bounds.minX + 1;
    this.sizeY = bounds.maxY - bounds.minY + 1;
    this.sizeZ = bounds.maxZ - bounds.minZ + 1;
    this.volume = this.sizeX * this.sizeY * this.sizeZ;

    this.streaming = false;
    this.viewRadius = 5; // chunks around player (5 -> 11x11 = 176x176 blocks)
    this.grid = null;    // Used in fixed RLE mode (Job Village)
    this.deltas = new Map();
    this.chunkDeltas = new Map(); // "cx,cz" -> Map<localIdx, num> for zero-alloc O(1) chunk generation!
    this._lastStreamKey = '';
    this._streamAllLoaded = false;
    this.facings = new Map(); // "x,y,z" -> 0(N) | 1(E) | 2(S) | 3(W)
    this.chunkData = new Map(); // "cx,cz" -> Uint8Array(16 * sizeY * 16)
    this.chunkGroups = new Map();

    this.numToId = {};
    this.idToNum = {};
    this.transparentNum = new Uint8Array(256);
    this.solidNum = new Uint8Array(256);
    this.lightLevelNum = new Uint8Array(256);
    this.lightColorNum = new Array(256);

    for (const def of Object.values(catalog)) {
      if (def.kind === 'block' && def.numId) {
        this.numToId[def.numId] = def.id;
        this.idToNum[def.id] = def.numId;
        this.transparentNum[def.numId] = def.transparent ? 1 : 0;
        this.solidNum[def.numId] = def.solid ? 1 : 0;
        const lp = LIGHT_PROPS[def.id];
        if (lp) {
          this.lightLevelNum[def.numId] = lp.level;
          this.lightColorNum[def.numId] = lp;
        }
      }
    }

    // Voxel block-light storage & reusable zero-GC multi-source BFS buffers
    this.chunkLights = new Map();       // "cx,cz" -> Array<{ x, y, z, level, r, g, b }>
    this.chunkLightScalar = new Map();  // "cx,cz" -> Uint8Array(16 * sizeY * 16)
    this._padW = CHUNK_SIZE + 2;
    this._padVol = this._padW * this.sizeY * this._padW;
    this._padR = new Float32Array(this._padVol);
    this._padG = new Float32Array(this._padVol);
    this._padB = new Float32Array(this._padVol);
    this._padMaxL = new Uint8Array(this._padVol);
    this._bfsSide = CHUNK_SIZE + MAX_LIGHT_LEVEL * 2; // 36
    this._bfsVol = this._bfsSide * this.sizeY * this._bfsSide;
    this._bfsVal = new Uint8Array(this._bfsVol);
    this._bfsSrc = new Uint16Array(this._bfsVol);
    this._bfsStamp = new Uint32Array(this._bfsVol);
    this._bfsCurStamp = 0;
    this._bfsQ = new Int32Array(this._bfsVol * 3);
    this._chunkArr = new Array(9);

    this.crossNums = new Set([
      this.idToNum['sapling'],
      this.idToNum['weed'],
      this.idToNum['seaweed'],
      this.idToNum['coral_pink'],
      this.idToNum['coral_blue'],
      this.idToNum['wheat_1'],
      this.idToNum['wheat_2'],
      this.idToNum['wheat_3'],
      this.idToNum['sign']
    ].filter(Boolean));
    this.ladderNum = this.idToNum['ladder'] || -1;
    this.fuseNum = this.idToNum['fuse'] || -1;
    this.wireNum = this.idToNum['redstone_wire'] || -1;
    this.plateNum = this.idToNum['pressure_plate'] || -1;
    this.leverOffNum = this.idToNum['lever_off'] || -1;
    this.leverOnNum = this.idToNum['lever_on'] || -1;
    this.torchNum = this.idToNum['torch'] || -1;
    this.stairNums = new Set([
      this.idToNum['stairs_wood'],
      this.idToNum['stairs_cobble'],
      this.idToNum['stairs_brick'],
      this.idToNum['stairs_stone'],
      this.idToNum['escalator_up'],
      this.idToNum['escalator_down']
    ].filter(Boolean));
    this.doorNums = new Set([
      this.idToNum['door_closed'], this.idToNum['door_open'],
      this.idToNum['door_stone_closed'], this.idToNum['door_stone_open'],
      this.idToNum['door_iron_closed'], this.idToNum['door_iron_open'],
      this.idToNum['door_glass_closed'], this.idToNum['door_glass_open'],
      this.idToNum['psd_closed'], this.idToNum['psd_open']
    ].filter(Boolean));
    this.stealthBeaconNum = this.idToNum['stealth_beacon'] || -1;
    this.npcBeaconNum = this.idToNum['npc_beacon'] || -1;
    this.warpBeaconNum = this.idToNum['warp_beacon'] || -1;
    this.invisibleBlockNum = this.idToNum['invisible_block'] || -1;
    this.showAdminBlocks = false;

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01));
    this.highlightBox = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
    );
    this.highlightBox.visible = false;
    this.scene.add(this.highlightBox);

    this.crackMat = new THREE.MeshBasicMaterial({
      map: this.textures.crackTextures?.[0] || null,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
    this.crackBox = new THREE.Mesh(new THREE.BoxGeometry(1.008, 1.008, 1.008), this.crackMat);
    this.crackBox.visible = false;
    this.scene.add(this.crackBox);

    this.particles = [];
    this.particlesEnabled = true;
    this.particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    this._lastCrackStage = -1;

    this.brushGroup = new THREE.Group();
    this.brushBoxes = [];
    const brushEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.005, 1.005, 1.005));
    const brushMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 25; i++) {
      const box = new THREE.LineSegments(brushEdges, brushMat);
      box.visible = false;
      this.brushGroup.add(box);
      this.brushBoxes.push(box);
    }
    this.scene.add(this.brushGroup);
  }

  setViewDistance(distBlocks) {
    this.viewRadius = Math.max(3, Math.min(8, Math.round(distBlocks / 24)));
  }

  setShowAdminBlocks(show) {
    const next = !!show;
    if (this.showAdminBlocks === next) return;
    this.showAdminBlocks = next;
    for (const ck of [...this.chunkGroups.keys()]) {
      const [cx, cz] = ck.split(',').map(Number);
      this.rebuildChunk(cx, cz);
    }
  }

  inBounds(x, y, z) {
    return (
      x >= this.bounds.minX && x <= this.bounds.maxX &&
      y >= this.bounds.minY && y <= this.bounds.maxY &&
      z >= this.bounds.minZ && z <= this.bounds.maxZ
    );
  }

  flatIndex(x, y, z) {
    return (x - this.bounds.minX) + this.sizeX * ((z - this.bounds.minZ) + this.sizeZ * (y - this.bounds.minY));
  }

  _chunkLocalIdx(lx, y, lz) {
    return lx + CHUNK_SIZE * (lz + CHUNK_SIZE * (y - this.bounds.minY));
  }

  _ensureChunkData(cx, cz) {
    const ck = `${cx},${cz}`;
    let data = this.chunkData.get(ck);
    if (data) return data;

    data = new Uint8Array(CHUNK_SIZE * this.sizeY * CHUNK_SIZE);
    const lights = [];
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    const minY = this.bounds.minY;
    const maxY = this.bounds.maxY;
    const idToNum = this.idToNum;
    const lightColorNum = this.lightColorNum;

    // 1. Fill deterministic base terrain (ZERO string allocations!)
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (wz < this.bounds.minZ || wz > this.bounds.maxZ) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const x = baseX + lx;
        if (x < this.bounds.minX || x > this.bounds.maxX) continue;
        for (let y = minY; y <= maxY; y++) {
          const id = getBaseBlock(x, y, wz);
          if (id) {
            const num = idToNum[id] || 0;
            if (num) data[this._chunkLocalIdx(lx, y, lz)] = num;
          }
        }
      }
    }

    // 2. Overlay only the deltas belonging to THIS chunk (O(chunk_deltas) instead of 24,576 lookups!)
    const cDeltas = this.chunkDeltas.get(ck);
    if (cDeltas) {
      for (const [idx, num] of cDeltas.entries()) {
        data[idx] = num;
      }
    }

    // 3. Scan light sources directly from the finalized Uint8Array
    for (let y = minY; y <= maxY; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wz = baseZ + lz;
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const num = data[this._chunkLocalIdx(lx, y, lz)];
          if (num !== 0) {
            const lp = lightColorNum[num];
            if (lp) lights.push({ x: baseX + lx, y, z: wz, level: lp.level, r: lp.r, g: lp.g, b: lp.b });
          }
        }
      }
    }

    this.chunkData.set(ck, data);
    this.chunkLights.set(ck, lights);
    return data;
  }

  _scanChunkLights(cx, cz) {
    const ck = `${cx},${cz}`;
    const lights = [];
    const startX = Math.max(this.bounds.minX, cx * CHUNK_SIZE);
    const endX = Math.min(this.bounds.maxX, cx * CHUNK_SIZE + CHUNK_SIZE - 1);
    const startZ = Math.max(this.bounds.minZ, cz * CHUNK_SIZE);
    const endZ = Math.min(this.bounds.maxZ, cz * CHUNK_SIZE + CHUNK_SIZE - 1);
    if (startX > endX || startZ > endZ) {
      this.chunkLights.set(ck, lights);
      return lights;
    }
    const cData = this.streaming ? this.chunkData.get(ck) : null;
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    for (let y = this.bounds.minY; y <= this.bounds.maxY; y++) {
      for (let z = startZ; z <= endZ; z++) {
        for (let x = startX; x <= endX; x++) {
          const num = cData
            ? cData[this._chunkLocalIdx(x - baseX, y, z - baseZ)]
            : (this.grid ? this.grid[this.flatIndex(x, y, z)] : 0);
          const lp = this.lightColorNum[num];
          if (lp) lights.push({ x, y, z, level: lp.level, r: lp.r, g: lp.g, b: lp.b });
        }
      }
    }
    this.chunkLights.set(ck, lights);
    return lights;
  }

  _padIdx(px, y, pz) {
    return px + this._padW * (pz + this._padW * (y - this.bounds.minY));
  }

  // Ultra-fast Single-Pass Multi-Source 6-neighbor BFS block-light propagation (blocked by opaque blocks!)
  _computeChunkLight(cx, cz) {
    const ck = `${cx},${cz}`;
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    const minPX = baseX - 1;
    const maxPX = baseX + CHUNK_SIZE;
    const minPZ = baseZ - 1;
    const maxPZ = baseZ + CHUNK_SIZE;

    const nearbyLights = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.chunkLights.get(`${cx + dx},${cz + dz}`);
        if (!list || list.length === 0) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (
            s.x + s.level >= minPX && s.x - s.level <= maxPX &&
            s.z + s.level >= minPZ && s.z - s.level <= maxPZ
          ) {
            nearbyLights.push(s);
          }
        }
      }
    }

    if (nearbyLights.length === 0) {
      this.chunkLightScalar.delete(ck);
      return false;
    }

    // Pre-cache 3x3 chunk Uint8Array references (zero Map.get / string alloc in BFS loop!)
    const chunkArr = this._chunkArr;
    if (this.streaming) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          chunkArr[(dx + 1) * 3 + (dz + 1)] = this.chunkData.get(`${cx + dx},${cz + dz}`) || null;
        }
      }
    }

    const padR = this._padR;
    const padG = this._padG;
    const padB = this._padB;
    const padMaxL = this._padMaxL;
    padR.fill(0);
    padG.fill(0);
    padB.fill(0);
    padMaxL.fill(0);

    const bfsSide = this._bfsSide;
    const bfsVal = this._bfsVal;
    const bfsSrc = this._bfsSrc;
    const bfsStamp = this._bfsStamp;
    const bfsQ = this._bfsQ;
    const minY = this.bounds.minY;
    const maxY = this.bounds.maxY;
    const minX = this.bounds.minX;
    const maxX = this.bounds.maxX;
    const minZ = this.bounds.minZ;
    const maxZ = this.bounds.maxZ;
    const transNum = this.transparentNum;
    const streaming = this.streaming;
    const grid = this.grid;
    const sizeX = this.sizeX;
    const sizeZ = this.sizeZ;

    this._bfsCurStamp++;
    if (this._bfsCurStamp === 0xffffffff) {
      bfsStamp.fill(0);
      this._bfsCurStamp = 1;
    }
    const stamp = this._bfsCurStamp;
    const offX = baseX - MAX_LIGHT_LEVEL;
    const offZ = baseZ - MAX_LIGHT_LEVEL;

    // Seed ALL nearby light sources into ONE multi-source BFS queue (highest level first)
    nearbyLights.sort((a, b) => b.level - a.level);
    let head = 0;
    let tail = 0;
    for (let li = 0; li < nearbyLights.length; li++) {
      const src = nearbyLights[li];
      const lx = src.x - offX;
      const ly = src.y - minY;
      const lz = src.z - offZ;
      if (lx < 0 || lx >= bfsSide || ly < 0 || ly >= this.sizeY || lz < 0 || lz >= bfsSide) continue;
      const idx = lx + bfsSide * (lz + bfsSide * ly);
      if (bfsStamp[idx] === stamp && bfsVal[idx] >= src.level) continue;
      bfsStamp[idx] = stamp;
      bfsVal[idx] = src.level;
      bfsSrc[idx] = li;
      bfsQ[tail++] = src.x;
      bfsQ[tail++] = src.y;
      bfsQ[tail++] = src.z;
    }

    while (head < tail) {
      const x = bfsQ[head++];
      const y = bfsQ[head++];
      const z = bfsQ[head++];
      const lx = x - offX;
      const ly = y - minY;
      const lz = z - offZ;
      const idx = lx + bfsSide * (lz + bfsSide * ly);
      const curL = bfsVal[idx];
      const src = nearbyLights[bfsSrc[idx]];

      // Deposit light into padded chunk grid if inside bounds
      if (x >= minPX && x <= maxPX && z >= minPZ && z <= maxPZ) {
        const pIdx = this._padIdx(x - minPX, y, z - minPZ);
        const f = LIGHT_FALLOFF[curL];
        const rr = src.r * f;
        const gg = src.g * f;
        const bb = src.b * f;
        if (rr > padR[pIdx]) padR[pIdx] = rr;
        if (gg > padG[pIdx]) padG[pIdx] = gg;
        if (bb > padB[pIdx]) padB[pIdx] = bb;
        if (curL > padMaxL[pIdx]) padMaxL[pIdx] = curL;
      }

      if (curL <= 1) continue;
      const nextL = curL - 1;
      const srcIdx = bfsSrc[idx];

      for (let d = 0; d < 6; d++) {
        const dir = DIRS_6[d];
        const nx = x + dir[0];
        const ny = y + dir[1];
        const nz = z + dir[2];
        if (nx < minX || nx > maxX || ny < minY || ny > maxY || nz < minZ || nz > maxZ) continue;
        const nlx = nx - offX;
        const nly = ny - minY;
        const nlz = nz - offZ;
        if (nlx < 0 || nlx >= bfsSide || nlz < 0 || nlz >= bfsSide) continue;

        const nIdx = nlx + bfsSide * (nlz + bfsSide * nly);
        if (bfsStamp[nIdx] === stamp && bfsVal[nIdx] >= nextL) continue;

        // Fast zero-alloc block lookup
        let nNum = 0;
        if (streaming) {
          const ncx = (nx >> 4) - cx + 1;
          const ncz = (nz >> 4) - cz + 1;
          const cd = (ncx >= 0 && ncx <= 2 && ncz >= 0 && ncz <= 2) ? chunkArr[ncx * 3 + ncz] : null;
          if (cd) {
            nNum = cd[(nx & 15) + 16 * ((nz & 15) + 16 * nly)];
          }
        } else if (grid) {
          nNum = grid[(nx - minX) + sizeX * ((nz - minZ) + sizeZ * nly)];
        }

        // Opaque blocks strictly block light!
        if (nNum !== 0 && transNum[nNum] !== 1) continue;

        bfsStamp[nIdx] = stamp;
        bfsVal[nIdx] = nextL;
        bfsSrc[nIdx] = srcIdx;
        bfsQ[tail++] = nx;
        bfsQ[tail++] = ny;
        bfsQ[tail++] = nz;
      }
    }

    // Store compact interior scalar light for O(1) player/entity queries
    const scalar = new Uint8Array(CHUNK_SIZE * this.sizeY * CHUNK_SIZE);
    for (let y = minY; y <= maxY; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          scalar[this._chunkLocalIdx(lx, y, lz)] = padMaxL[this._padIdx(lx + 1, y, lz + 1)];
        }
      }
    }
    this.chunkLightScalar.set(ck, scalar);
    return true;
  }

  getBlockLightAt(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const scalar = this.chunkLightScalar.get(`${cx},${cz}`);
    if (!scalar) return 0;
    return scalar[this._chunkLocalIdx(x - cx * CHUNK_SIZE, y, z - cz * CHUNK_SIZE)];
  }

  _hasLightNear(x, y, z, radius = MAX_LIGHT_LEVEL + 1) {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.chunkLights.get(`${cx + dx},${cz + dz}`);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (Math.abs(s.x - x) <= radius && Math.abs(s.y - y) <= radius && Math.abs(s.z - z) <= radius) {
            return true;
          }
        }
      }
    }
    return false;
  }

  getNum(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    if (!this.streaming) {
      return this.grid ? this.grid[this.flatIndex(x, y, z)] : 0;
    }
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const data = this.chunkData.get(`${cx},${cz}`);
    if (data) {
      const lx = x - cx * CHUNK_SIZE;
      const lz = z - cz * CHUNK_SIZE;
      return data[this._chunkLocalIdx(lx, y, lz)];
    }
    const k = `${x},${y},${z}`;
    const id = this.deltas.has(k) ? this.deltas.get(k) : getBaseBlock(x, y, z);
    return id ? (this.idToNum[id] || 0) : 0;
  }

  getBlock(x, y, z) {
    const num = this.getNum(x, y, z);
    return num === 0 ? null : (this.numToId[num] || null);
  }

  isSolid(x, y, z) {
    const num = this.getNum(x, y, z);
    return num !== 0 && this.solidNum[num] === 1;
  }

  _clearAllChunks() {
    for (const g of this.chunkGroups.values()) {
      this._disposeGroup(g);
      this.worldGroup.remove(g);
    }
    this.chunkGroups.clear();
    this.chunkData.clear();
    this.chunkLights.clear();
    this.chunkLightScalar.clear();
  }

  // Fixed RLE mode (used by Job Experience Village 64x24x64)
  loadFromRLE(rle) {
    this.streaming = false;
    this._clearAllChunks();
    this.grid = new Uint8Array(this.volume);

    let pos = 0;
    for (let i = 0; i < rle.length; i += 2) {
      const val = rle[i];
      const count = rle[i + 1];
      this.grid.fill(val, pos, Math.min(this.volume, pos + count));
      pos += count;
      if (pos >= this.volume) break;
    }

    const minCx = Math.floor(this.bounds.minX / CHUNK_SIZE);
    const maxCx = Math.floor(this.bounds.maxX / CHUNK_SIZE);
    const minCz = Math.floor(this.bounds.minZ / CHUNK_SIZE);
    const maxCz = Math.floor(this.bounds.maxZ / CHUNK_SIZE);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) this._scanChunkLights(cx, cz);
    }
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) this.rebuildChunk(cx, cz);
    }
  }

  // Dynamic Chunk Streaming mode (used by 1024x96x1024 Sandbox World!)
  loadStreaming(deltasObj, initialPos) {
    this.streaming = true;
    this.grid = null;
    this._clearAllChunks();
    this.deltas.clear();
    this.chunkDeltas.clear();
    this._lastStreamKey = '';
    this._streamAllLoaded = false;
    for (const [k, v] of Object.entries(deltasObj || {})) {
      this.deltas.set(k, v);
      const c1 = k.indexOf(',');
      const c2 = k.indexOf(',', c1 + 1);
      const x = Number(k.slice(0, c1));
      const y = Number(k.slice(c1 + 1, c2));
      const z = Number(k.slice(c2 + 1));
      if (y < this.bounds.minY || y > this.bounds.maxY) continue;
      const cx = Math.floor(x / CHUNK_SIZE);
      const cz = Math.floor(z / CHUNK_SIZE);
      const ck = `${cx},${cz}`;
      let map = this.chunkDeltas.get(ck);
      if (!map) { map = new Map(); this.chunkDeltas.set(ck, map); }
      map.set(this._chunkLocalIdx(x - cx * CHUNK_SIZE, y, z - cz * CHUNK_SIZE), v ? (this.idToNum[v] || 0) : 0);
    }
    // Synchronously build immediate 3x3 chunks around spawn so the ground & plaza lights are ready on frame 1!
    const pcx = Math.floor((initialPos?.x || 0) / CHUNK_SIZE);
    const pcz = Math.floor((initialPos?.z || 0) / CHUNK_SIZE);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        this._ensureChunkData(pcx + dx, pcz + dz);
      }
    }
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        this.rebuildChunk(pcx + dx, pcz + dz);
      }
    }
  }

  // Called each frame: streams in nearest chunks & unloads distant chunks (O(1) fast-path when stationary!)
  updateStreaming(playerPos) {
    if (!this.streaming) return;
    const pcx = Math.floor(playerPos.x / CHUNK_SIZE);
    const pcz = Math.floor(playerPos.z / CHUNK_SIZE);
    const r = this.viewRadius;
    const streamKey = `${pcx},${pcz},${r}`;
    if (this._streamAllLoaded && streamKey === this._lastStreamKey) return;

    const unloadR = r + 2;
    const minCx = Math.floor(this.bounds.minX / CHUNK_SIZE);
    const maxCx = Math.floor(this.bounds.maxX / CHUNK_SIZE);
    const minCz = Math.floor(this.bounds.minZ / CHUNK_SIZE);
    const maxCz = Math.floor(this.bounds.maxZ / CHUNK_SIZE);

    // 1. Unload distant chunks only when player crosses into a new chunk or viewRadius changes
    if (streamKey !== this._lastStreamKey) {
      this._lastStreamKey = streamKey;
      this._streamAllLoaded = false;
      for (const ck of [...this.chunkGroups.keys()]) {
        const comma = ck.indexOf(',');
        const cx = Number(ck.slice(0, comma));
        const cz = Number(ck.slice(comma + 1));
        if (Math.abs(cx - pcx) > unloadR || Math.abs(cz - pcz) > unloadR) {
          const g = this.chunkGroups.get(ck);
          if (g) { this._disposeGroup(g); this.worldGroup.remove(g); }
          this.chunkGroups.delete(ck);
          this.chunkData.delete(ck);
          this.chunkLights.delete(ck);
          this.chunkLightScalar.delete(ck);
        }
      }
    }

    // 2. Find closest unloaded chunk within viewRadius
    let bestCx = 0, bestCz = 0, bestDistSq = Infinity;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const dSq = dx * dx + dz * dz;
        if (dSq > r * r + 2 || dSq >= bestDistSq) continue;
        const cx = pcx + dx, cz = pcz + dz;
        if (cx < minCx || cx > maxCx || cz < minCz || cz > maxCz) continue;
        if (!this.chunkGroups.has(`${cx},${cz}`)) {
          bestDistSq = dSq;
          bestCx = cx;
          bestCz = cz;
        }
      }
    }

    if (bestDistSq === Infinity) {
      this._streamAllLoaded = true;
      return;
    }

    this._ensureChunkData(bestCx, bestCz);
    this.rebuildChunk(bestCx, bestCz);
  }

  _writeBlockInternal(x, y, z, blockId) {
    const num = blockId ? (this.idToNum[blockId] || 0) : 0;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const ck = `${cx},${cz}`;
    let oldNum = 0;

    if (!this.streaming) {
      if (this.grid) {
        const fi = this.flatIndex(x, y, z);
        oldNum = this.grid[fi];
        this.grid[fi] = num;
      }
    } else {
      const k = `${x},${y},${z}`;
      this.deltas.set(k, blockId || null);
      const localIdx = this._chunkLocalIdx(x - cx * CHUNK_SIZE, y, z - cz * CHUNK_SIZE);
      let cMap = this.chunkDeltas.get(ck);
      if (!cMap) { cMap = new Map(); this.chunkDeltas.set(ck, cMap); }
      cMap.set(localIdx, num);
      const data = this.chunkData.get(ck);
      if (data) {
        oldNum = data[localIdx];
        data[localIdx] = num;
      }
    }

    // Keep chunkLights up to date when a light-emitting block is added or removed
    const oldIsLight = this.lightLevelNum[oldNum] > 0;
    const newLp = this.lightColorNum[num];
    if (oldIsLight || newLp) {
      let list = this.chunkLights.get(ck);
      if (list) {
        if (oldIsLight) {
          list = list.filter(s => !(s.x === x && s.y === y && s.z === z));
        }
        if (newLp) {
          list.push({ x, y, z, level: newLp.level, r: newLp.r, g: newLp.g, b: newLp.b });
        }
        this.chunkLights.set(ck, list);
      }
    }
    return oldIsLight || !!newLp;
  }

  setFacings(facingsObj) {
    this.facings.clear();
    for (const [k, v] of Object.entries(facingsObj || {})) {
      this.facings.set(k, Number(v) & 3);
    }
  }

  setFacing(x, y, z, f) {
    const k = `${x},${y},${z}`;
    if (f === null || f === undefined) this.facings.delete(k);
    else this.facings.set(k, Number(f) & 3);
  }

  setBlock(x, y, z, blockId, facing) {
    if (!this.inBounds(x, y, z)) return;
    if (facing !== undefined) this.setFacing(x, y, z, facing);
    else if (!blockId) this.facings.delete(`${x},${y},${z}`);
    const lightChanged = this._writeBlockInternal(x, y, z, blockId);

    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const toRebuild = new Set([`${cx},${cz}`]);
    const localX = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const localZ = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    if (localX === 0) toRebuild.add(`${cx - 1},${cz}`);
    if (localX === CHUNK_SIZE - 1) toRebuild.add(`${cx + 1},${cz}`);
    if (localZ === 0) toRebuild.add(`${cx},${cz - 1}`);
    if (localZ === CHUNK_SIZE - 1) toRebuild.add(`${cx},${cz + 1}`);

    // Only rebuild neighbor chunks actually within light reach (not all 9 unconditionally!)
    if (lightChanged || this._hasLightNear(x, y, z)) {
      if (localX < MAX_LIGHT_LEVEL) toRebuild.add(`${cx - 1},${cz}`);
      if (localX >= CHUNK_SIZE - MAX_LIGHT_LEVEL) toRebuild.add(`${cx + 1},${cz}`);
      if (localZ < MAX_LIGHT_LEVEL) toRebuild.add(`${cx},${cz - 1}`);
      if (localZ >= CHUNK_SIZE - MAX_LIGHT_LEVEL) toRebuild.add(`${cx},${cz + 1}`);
    }

    for (const ck of toRebuild) {
      if (!this.streaming || this.chunkGroups.has(ck)) {
        const [rx, rz] = ck.split(',').map(Number);
        this.rebuildChunk(rx, rz);
      }
    }
  }

  applyBatch(changes) {
    const dirty = new Set();
    for (const c of changes) {
      if (!this.inBounds(c.x, c.y, c.z)) continue;
      if (c.facing !== undefined) this.setFacing(c.x, c.y, c.z, c.facing);
      else if (!c.block) this.facings.delete(`${c.x},${c.y},${c.z}`);
      const lightChanged = this._writeBlockInternal(c.x, c.y, c.z, c.block);
      const cx = Math.floor(c.x / CHUNK_SIZE);
      const cz = Math.floor(c.z / CHUNK_SIZE);
      dirty.add(`${cx},${cz}`);
      const lx = ((c.x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const lz = ((c.z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      if (lx === 0) dirty.add(`${cx - 1},${cz}`);
      if (lx === CHUNK_SIZE - 1) dirty.add(`${cx + 1},${cz}`);
      if (lz === 0) dirty.add(`${cx},${cz - 1}`);
      if (lz === CHUNK_SIZE - 1) dirty.add(`${cx},${cz + 1}`);
      if (lightChanged || this._hasLightNear(c.x, c.y, c.z)) {
        if (lx < MAX_LIGHT_LEVEL) dirty.add(`${cx - 1},${cz}`);
        if (lx >= CHUNK_SIZE - MAX_LIGHT_LEVEL) dirty.add(`${cx + 1},${cz}`);
        if (lz < MAX_LIGHT_LEVEL) dirty.add(`${cx},${cz - 1}`);
        if (lz >= CHUNK_SIZE - MAX_LIGHT_LEVEL) dirty.add(`${cx},${cz + 1}`);
      }
    }
    for (const ck of dirty) {
      if (!this.streaming || this.chunkGroups.has(ck)) {
        const [rx, rz] = ck.split(',').map(Number);
        this.rebuildChunk(rx, rz);
      }
    }
  }

  _disposeGroup(group) {
    group.traverse((obj) => { if (obj.geometry) obj.geometry.dispose(); });
  }

  rebuildChunk(cx, cz) {
    const ck = `${cx},${cz}`;
    const oldGroup = this.chunkGroups.get(ck);
    if (oldGroup) {
      this._disposeGroup(oldGroup);
      this.worldGroup.remove(oldGroup);
      this.chunkGroups.delete(ck);
    }

    const startX = Math.max(this.bounds.minX, cx * CHUNK_SIZE);
    const endX = Math.min(this.bounds.maxX, cx * CHUNK_SIZE + CHUNK_SIZE - 1);
    const startZ = Math.max(this.bounds.minZ, cz * CHUNK_SIZE);
    const endZ = Math.min(this.bounds.maxZ, cz * CHUNK_SIZE + CHUNK_SIZE - 1);
    if (startX > endX || startZ > endZ) return;

    const cData = this.streaming ? this._ensureChunkData(cx, cz) : null;
    if (!this.chunkLights.has(ck)) this._scanChunkLights(cx, cz);
    const hasLight = this._computeChunkLight(cx, cz);
    const padR = this._padR;
    const padG = this._padG;
    const padB = this._padB;
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    const minPX = baseX - 1;
    const minPZ = baseZ - 1;
    const minY = this.bounds.minY;
    const maxY = this.bounds.maxY;

    const buckets = new Map();
    const getBucket = (blockId, faceKind) => {
      const key = `${blockId}:${faceKind}`;
      let buf = buckets.get(key);
      if (!buf) {
        buf = { blockId, faceKind, positions: [], normals: [], uvs: [], lights: [], aoDarks: [], indices: [] };
        buckets.set(key, buf);
      }
      return buf;
    };

    const isOpaqueFast = (qx, qy, qz) => {
      if (qy < minY || qy > maxY) return false;
      let qNum;
      if (cData && qx >= baseX && qx < baseX + CHUNK_SIZE && qz >= baseZ && qz < baseZ + CHUNK_SIZE) {
        qNum = cData[this._chunkLocalIdx(qx - baseX, qy, qz - baseZ)];
      } else {
        qNum = this.getNum(qx, qy, qz);
      }
      return qNum !== 0 && this.transparentNum[qNum] === 0;
    };

    const pushSubBox = (blockId, bx, by, bz, x0, y0, z0, x1, y1, z1, lr, lg, lb, aoVal = 0.05) => {
      for (let f = 0; f < 6; f++) {
        const face = FACES[f];
        const buf = getBucket(blockId, face.faceKind);
        const base = buf.positions.length / 3;
        for (let i = 0; i < 4; i++) {
          const c = face.corners[i];
          buf.positions.push(
            bx + (c[0] ? x1 : x0),
            by + (c[1] ? y1 : y0),
            bz + (c[2] ? z1 : z0)
          );
          buf.normals.push(face.dir[0], face.dir[1], face.dir[2]);
          buf.uvs.push(UVS[i][0], UVS[i][1]);
          buf.lights.push(lr, lg, lb);
          buf.aoDarks.push(aoVal);
        }
        buf.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };

    for (let y = minY; y <= maxY; y++) {
      for (let z = startZ; z <= endZ; z++) {
        for (let x = startX; x <= endX; x++) {
          const num = cData
            ? cData[this._chunkLocalIdx(x - baseX, y, z - baseZ)]
            : this.grid[this.flatIndex(x, y, z)];
          if (num === 0) continue;
          if ((num === this.stealthBeaconNum || num === this.npcBeaconNum || num === this.warpBeaconNum) && !this.showAdminBlocks) continue;
          if (num === this.invisibleBlockNum) continue;
          const blockId = this.numToId[num];
          if (!blockId) continue;

          if (num === this.warpBeaconNum) {
            pushSubBox('warp_beacon', x, y, z, 0.10, 0.02, 0.10, 0.90, 0.22, 0.90, 0.35, 0.85, 1.0, 0);
            continue;
          }

          if (num === this.npcBeaconNum) {
            const fDir = this.facings.get(`${x},${y},${z}`) || 0;
            // Translucent emerald beacon base with rotated top arrow texture (pointing along fDir!)
            const x0 = 0.08, y0 = 0.02, z0 = 0.08, x1 = 0.92, y1 = 0.16, z1 = 0.92;
            for (let f = 0; f < 6; f++) {
              const face = FACES[f];
              const buf = getBucket(blockId, face.faceKind);
              const base = buf.positions.length / 3;
              for (let i = 0; i < 4; i++) {
                const c = face.corners[i];
                buf.positions.push(x + (c[0] ? x1 : x0), y + (c[1] ? y1 : y0), z + (c[2] ? z1 : z0));
                buf.normals.push(face.dir[0], face.dir[1], face.dir[2]);
                const uv = (f === 2) ? UVS[(i + fDir) & 3] : UVS[i];
                buf.uvs.push(uv[0], uv[1]);
                buf.lights.push(0.45, 0.95, 0.72);
                buf.aoDarks.push(0);
              }
              buf.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
            }
            // Raised 3D yellow-gold directional arrow pointing strictly in fDir (0=N/-Z, 1=E/+X, 2=S/+Z, 3=W/-X)
            if (fDir === 0) {
              pushSubBox('wool_yellow', x, y, z, 0.43, 0.16, 0.30, 0.57, 0.28, 0.80, 0.9, 0.85, 0.2, 0);
              pushSubBox('wool_yellow', x, y, z, 0.28, 0.16, 0.20, 0.72, 0.30, 0.36, 1.0, 0.95, 0.3, 0);
              pushSubBox('wool_yellow', x, y, z, 0.38, 0.16, 0.08, 0.62, 0.30, 0.20, 1.0, 0.95, 0.3, 0);
            } else if (fDir === 1) {
              pushSubBox('wool_yellow', x, y, z, 0.20, 0.16, 0.43, 0.70, 0.28, 0.57, 0.9, 0.85, 0.2, 0);
              pushSubBox('wool_yellow', x, y, z, 0.64, 0.16, 0.28, 0.80, 0.30, 0.72, 1.0, 0.95, 0.3, 0);
              pushSubBox('wool_yellow', x, y, z, 0.80, 0.16, 0.38, 0.92, 0.30, 0.62, 1.0, 0.95, 0.3, 0);
            } else if (fDir === 2) {
              pushSubBox('wool_yellow', x, y, z, 0.43, 0.16, 0.20, 0.57, 0.28, 0.70, 0.9, 0.85, 0.2, 0);
              pushSubBox('wool_yellow', x, y, z, 0.28, 0.16, 0.64, 0.72, 0.30, 0.80, 1.0, 0.95, 0.3, 0);
              pushSubBox('wool_yellow', x, y, z, 0.38, 0.16, 0.80, 0.62, 0.30, 0.92, 1.0, 0.95, 0.3, 0);
            } else {
              pushSubBox('wool_yellow', x, y, z, 0.30, 0.16, 0.43, 0.80, 0.28, 0.57, 0.9, 0.85, 0.2, 0);
              pushSubBox('wool_yellow', x, y, z, 0.20, 0.16, 0.28, 0.36, 0.30, 0.72, 1.0, 0.95, 0.3, 0);
              pushSubBox('wool_yellow', x, y, z, 0.08, 0.16, 0.38, 0.20, 0.30, 0.62, 1.0, 0.95, 0.3, 0);
            }
            continue;
          }

          if (num === this.torchNum) {
            let lr = 1.0, lg = 0.85, lb = 0.55;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = Math.max(lr, padR[pIdx]); lg = Math.max(lg, padG[pIdx]); lb = Math.max(lb, padB[pIdx]);
            }
            pushSubBox(blockId, x, y, z, 0.42, 0, 0.42, 0.58, 0.72, 0.58, lr, lg, lb, 0);
            continue;
          }

          if (num === this.plateNum) {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            pushSubBox(blockId, x, y, z, 0.08, 0, 0.08, 0.92, 0.08, 0.92, lr, lg, lb, 0.06);
            continue;
          }

          if (num === this.leverOffNum || num === this.leverOnNum) {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            // Base stone pedestal + tilted switch handle
            pushSubBox(blockId, x, y, z, 0.28, 0, 0.28, 0.72, 0.18, 0.72, lr, lg, lb, 0.08);
            if (num === this.leverOnNum) {
              pushSubBox(blockId, x, y, z, 0.44, 0.16, 0.22, 0.56, 0.68, 0.46, Math.max(lr, 0.9), lg, lb, 0);
            } else {
              pushSubBox(blockId, x, y, z, 0.44, 0.16, 0.54, 0.56, 0.68, 0.78, lr, lg, lb, 0.05);
            }
            continue;
          }

          if (this.doorNums.has(num)) {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const baseFacing = this.facings.get(`${x},${y},${z}`) || 0;
            const isOpen = blockId.endsWith('_open');
            const fDir = isOpen ? ((baseFacing + 1) & 3) : baseFacing;
            if (fDir === 0) pushSubBox(blockId, x, y, z, 0, 0, 0, 1, 1, 0.18, lr, lg, lb, 0.08);
            else if (fDir === 1) pushSubBox(blockId, x, y, z, 0.82, 0, 0, 1, 1, 1, lr, lg, lb, 0.08);
            else if (fDir === 2) pushSubBox(blockId, x, y, z, 0, 0, 0.82, 1, 1, 1, lr, lg, lb, 0.08);
            else pushSubBox(blockId, x, y, z, 0, 0, 0, 0.18, 1, 1, lr, lg, lb, 0.08);
            continue;
          }

          if (this.stairNums.has(num)) {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const fDir = this.facings.get(`${x},${y},${z}`) || 0;
            // Lower half-step + 4-direction rotated upper step!
            pushSubBox(blockId, x, y, z, 0, 0, 0, 1, 0.5, 1, lr, lg, lb, 0.10);
            if (fDir === 0) pushSubBox(blockId, x, y, z, 0, 0.5, 0, 1, 1, 0.5, lr, lg, lb, 0.06);
            else if (fDir === 1) pushSubBox(blockId, x, y, z, 0.5, 0.5, 0, 1, 1, 1, lr, lg, lb, 0.06);
            else if (fDir === 2) pushSubBox(blockId, x, y, z, 0, 0.5, 0.5, 1, 1, 1, lr, lg, lb, 0.06);
            else pushSubBox(blockId, x, y, z, 0, 0.5, 0, 0.5, 1, 1, lr, lg, lb, 0.06);
            continue;
          }

          if (blockId.startsWith('slab_')) {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            // Thin 0.18-block floor tile / metal plate / carpet panel!
            pushSubBox(blockId, x, y, z, 0, 0, 0, 1, 0.18, 1, lr, lg, lb, 0.04);
            continue;
          }

          if (blockId.startsWith('furn_') && blockId !== 'furn_cabinet') {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const fDir = this.facings.get(`${x},${y},${z}`) || 0;
            if (blockId === 'furn_office_desk') {
              // Wooden desk top + 2 side panels + dual monitor on back edge
              pushSubBox(blockId, x, y, z, 0.02, 0.68, 0.02, 0.98, 0.78, 0.98, lr, lg, lb, 0.06);
              pushSubBox(blockId, x, y, z, 0.04, 0, 0.08, 0.14, 0.68, 0.92, lr, lg, lb, 0.10);
              pushSubBox(blockId, x, y, z, 0.86, 0, 0.08, 0.96, 0.68, 0.92, lr, lg, lb, 0.10);
              if (fDir === 0) pushSubBox('furn_tv_screen', x, y, z, 0.12, 0.78, 0.08, 0.88, 1.24, 0.18, lr, lg, lb, 0.04);
              else if (fDir === 1) pushSubBox('furn_tv_screen', x, y, z, 0.82, 0.78, 0.12, 0.92, 1.24, 0.88, lr, lg, lb, 0.04);
              else if (fDir === 2) pushSubBox('furn_tv_screen', x, y, z, 0.12, 0.78, 0.82, 0.88, 1.24, 0.92, lr, lg, lb, 0.04);
              else pushSubBox('furn_tv_screen', x, y, z, 0.08, 0.78, 0.12, 0.18, 1.24, 0.88, lr, lg, lb, 0.04);
            } else if (blockId === 'furn_office_chair') {
              // Wheeled base + stem + seat cushion + 4-way backrest
              pushSubBox(blockId, x, y, z, 0.28, 0, 0.28, 0.72, 0.08, 0.72, lr, lg, lb, 0.12);
              pushSubBox(blockId, x, y, z, 0.44, 0.08, 0.44, 0.56, 0.40, 0.56, lr, lg, lb, 0.10);
              pushSubBox(blockId, x, y, z, 0.18, 0.40, 0.18, 0.82, 0.50, 0.82, lr, lg, lb, 0.08);
              if (fDir === 0) pushSubBox(blockId, x, y, z, 0.18, 0.50, 0.70, 0.82, 0.96, 0.82, lr, lg, lb, 0.06);
              else if (fDir === 1) pushSubBox(blockId, x, y, z, 0.18, 0.50, 0.18, 0.30, 0.96, 0.82, lr, lg, lb, 0.06);
              else if (fDir === 2) pushSubBox(blockId, x, y, z, 0.18, 0.50, 0.18, 0.82, 0.96, 0.30, lr, lg, lb, 0.06);
              else pushSubBox(blockId, x, y, z, 0.70, 0.50, 0.18, 0.82, 0.96, 0.82, lr, lg, lb, 0.06);
            } else if (blockId === 'furn_white_table') {
              // Crisp white meeting/training table + 4 slim silver legs
              pushSubBox(blockId, x, y, z, 0.02, 0.70, 0.02, 0.98, 0.80, 0.98, lr, lg, lb, 0.05);
              pushSubBox('stone', x, y, z, 0.08, 0, 0.08, 0.16, 0.70, 0.16, lr, lg, lb, 0.10);
              pushSubBox('stone', x, y, z, 0.84, 0, 0.08, 0.92, 0.70, 0.16, lr, lg, lb, 0.10);
              pushSubBox('stone', x, y, z, 0.08, 0, 0.84, 0.16, 0.70, 0.92, lr, lg, lb, 0.10);
              pushSubBox('stone', x, y, z, 0.84, 0, 0.84, 0.92, 0.70, 0.92, lr, lg, lb, 0.10);
            } else if (blockId === 'furn_partition') {
              // Thin modern gray office desk partition panel (4-way)
              if (fDir === 0 || fDir === 2) pushSubBox(blockId, x, y, z, 0, 0, 0.42, 1, 1.15, 0.58, lr, lg, lb, 0.06);
              else pushSubBox(blockId, x, y, z, 0.42, 0, 0, 0.58, 1.15, 1, lr, lg, lb, 0.06);
            } else if (blockId === 'furn_potted_plant') {
              // White ceramic planter pot + lush green foliage bush
              pushSubBox('wool_white', x, y, z, 0.24, 0, 0.24, 0.76, 0.42, 0.76, lr, lg, lb, 0.08);
              pushSubBox('leaves', x, y, z, 0.14, 0.42, 0.14, 0.86, 0.96, 0.86, lr, lg, lb, 0.06);
            } else if (blockId === 'furn_cafe_table') {
              // Warm wood cafe tabletop + center pedestal & base
              pushSubBox(blockId, x, y, z, 0.06, 0.72, 0.06, 0.94, 0.82, 0.94, lr, lg, lb, 0.06);
              pushSubBox('furn_office_chair', x, y, z, 0.43, 0.06, 0.43, 0.57, 0.72, 0.57, lr, lg, lb, 0.10);
              pushSubBox('furn_office_chair', x, y, z, 0.24, 0, 0.24, 0.76, 0.06, 0.76, lr, lg, lb, 0.12);
            } else if (blockId === 'furn_sofa') {
              // Cozy lounge sofa seat + 4-way cushioned backrest & side arms
              pushSubBox(blockId, x, y, z, 0.04, 0, 0.04, 0.96, 0.44, 0.96, lr, lg, lb, 0.08);
              if (fDir === 0) pushSubBox(blockId, x, y, z, 0.04, 0.44, 0.72, 0.96, 0.92, 0.96, lr, lg, lb, 0.06);
              else if (fDir === 1) pushSubBox(blockId, x, y, z, 0.04, 0.44, 0.04, 0.28, 0.92, 0.96, lr, lg, lb, 0.06);
              else if (fDir === 2) pushSubBox(blockId, x, y, z, 0.04, 0.44, 0.04, 0.96, 0.92, 0.28, lr, lg, lb, 0.06);
              else pushSubBox(blockId, x, y, z, 0.72, 0.44, 0.04, 0.96, 0.92, 0.96, lr, lg, lb, 0.06);
            } else if (blockId === 'furn_tv_screen') {
              // Sleek wide dark display board / electronic whiteboard (4-way)
              // Wall-mounted 4-way flat-screen TV monitor
              if (fDir === 0) pushSubBox(blockId, x, y, z, 0.02, 0.12, 0.84, 0.98, 0.96, 0.98, lr, lg, lb, 0.04);
              else if (fDir === 1) pushSubBox(blockId, x, y, z, 0.02, 0.12, 0.02, 0.16, 0.96, 0.98, lr, lg, lb, 0.04);
              else if (fDir === 2) pushSubBox(blockId, x, y, z, 0.02, 0.12, 0.02, 0.98, 0.96, 0.16, lr, lg, lb, 0.04);
              else pushSubBox(blockId, x, y, z, 0.84, 0.12, 0.02, 0.98, 0.96, 0.98, lr, lg, lb, 0.04);
            } else if (blockId === 'furn_ceiling_ac') {
              // Slim 4-way ceiling cassette air conditioner unit
              pushSubBox(blockId, x, y, z, 0.06, 0.78, 0.06, 0.94, 0.99, 0.94, lr, lg, lb, 0.04);
            } else if (blockId === 'furn_toilet_closed' || blockId === 'furn_toilet_open') {
              // 4-way white ceramic toilet: pedestal + bowl + rear tank + open/closed lid!
              const open = blockId === 'furn_toilet_open';
              if (fDir === 0) {
                pushSubBox('wool_white', x, y, z, 0.24, 0, 0.68, 0.76, 0.94, 0.96, lr, lg, lb, 0.06); // tank (south)
                pushSubBox('wool_white', x, y, z, 0.30, 0, 0.20, 0.70, 0.28, 0.68, lr, lg, lb, 0.10); // base
                pushSubBox(blockId, x, y, z, 0.22, 0.28, 0.14, 0.78, 0.46, 0.68, lr, lg, lb, 0.06);   // bowl
                if (open) pushSubBox('wool_white', x, y, z, 0.24, 0.46, 0.60, 0.76, 0.96, 0.68, lr, lg, lb, 0.04);
                else pushSubBox('wool_white', x, y, z, 0.22, 0.46, 0.14, 0.78, 0.54, 0.68, lr, lg, lb, 0.04);
              } else if (fDir === 1) {
                pushSubBox('wool_white', x, y, z, 0.04, 0, 0.24, 0.32, 0.94, 0.76, lr, lg, lb, 0.06); // tank (west)
                pushSubBox('wool_white', x, y, z, 0.32, 0, 0.30, 0.80, 0.28, 0.70, lr, lg, lb, 0.10);
                pushSubBox(blockId, x, y, z, 0.32, 0.28, 0.22, 0.86, 0.46, 0.78, lr, lg, lb, 0.06);
                if (open) pushSubBox('wool_white', x, y, z, 0.32, 0.46, 0.24, 0.40, 0.96, 0.76, lr, lg, lb, 0.04);
                else pushSubBox('wool_white', x, y, z, 0.32, 0.46, 0.22, 0.86, 0.54, 0.78, lr, lg, lb, 0.04);
              } else if (fDir === 2) {
                pushSubBox('wool_white', x, y, z, 0.24, 0, 0.04, 0.76, 0.94, 0.32, lr, lg, lb, 0.06); // tank (north)
                pushSubBox('wool_white', x, y, z, 0.30, 0, 0.32, 0.70, 0.28, 0.80, lr, lg, lb, 0.10);
                pushSubBox(blockId, x, y, z, 0.22, 0.28, 0.32, 0.78, 0.46, 0.86, lr, lg, lb, 0.06);
                if (open) pushSubBox('wool_white', x, y, z, 0.24, 0.46, 0.32, 0.76, 0.96, 0.40, lr, lg, lb, 0.04);
                else pushSubBox('wool_white', x, y, z, 0.22, 0.46, 0.32, 0.78, 0.54, 0.86, lr, lg, lb, 0.04);
              } else {
                pushSubBox('wool_white', x, y, z, 0.68, 0, 0.24, 0.96, 0.94, 0.76, lr, lg, lb, 0.06); // tank (east)
                pushSubBox('wool_white', x, y, z, 0.20, 0, 0.30, 0.68, 0.28, 0.70, lr, lg, lb, 0.10);
                pushSubBox(blockId, x, y, z, 0.14, 0.28, 0.22, 0.68, 0.46, 0.78, lr, lg, lb, 0.06);
                if (open) pushSubBox('wool_white', x, y, z, 0.60, 0.46, 0.24, 0.68, 0.96, 0.76, lr, lg, lb, 0.04);
                else pushSubBox('wool_white', x, y, z, 0.14, 0.46, 0.22, 0.68, 0.54, 0.78, lr, lg, lb, 0.04);
              }
            } else if (blockId === 'furn_urinal') {
              // 4-way wall-mounted white ceramic urinal + chrome flush valve
              if (fDir === 0) {
                pushSubBox('wool_white', x, y, z, 0.24, 0.18, 0.74, 0.76, 0.92, 0.98, lr, lg, lb, 0.06);
                pushSubBox('wool_white', x, y, z, 0.24, 0.18, 0.48, 0.76, 0.34, 0.74, lr, lg, lb, 0.08);
                pushSubBox('stone', x, y, z, 0.44, 0.92, 0.78, 0.56, 1.0, 0.90, lr, lg, lb, 0.04);
              } else if (fDir === 1) {
                pushSubBox('wool_white', x, y, z, 0.02, 0.18, 0.24, 0.26, 0.92, 0.76, lr, lg, lb, 0.06);
                pushSubBox('wool_white', x, y, z, 0.26, 0.18, 0.24, 0.52, 0.34, 0.76, lr, lg, lb, 0.08);
                pushSubBox('stone', x, y, z, 0.10, 0.92, 0.44, 0.22, 1.0, 0.56, lr, lg, lb, 0.04);
              } else if (fDir === 2) {
                pushSubBox('wool_white', x, y, z, 0.24, 0.18, 0.02, 0.76, 0.92, 0.26, lr, lg, lb, 0.06);
                pushSubBox('wool_white', x, y, z, 0.24, 0.18, 0.26, 0.76, 0.34, 0.52, lr, lg, lb, 0.08);
                pushSubBox('stone', x, y, z, 0.44, 0.92, 0.10, 0.56, 1.0, 0.22, lr, lg, lb, 0.04);
              } else {
                pushSubBox('wool_white', x, y, z, 0.74, 0.18, 0.24, 0.98, 0.92, 0.76, lr, lg, lb, 0.06);
                pushSubBox('wool_white', x, y, z, 0.48, 0.18, 0.24, 0.74, 0.34, 0.76, lr, lg, lb, 0.08);
                pushSubBox('stone', x, y, z, 0.78, 0.92, 0.44, 0.90, 1.0, 0.56, lr, lg, lb, 0.04);
              }
            } else if (blockId === 'furn_aquarium') {
              // 3D Glass Fish Tank on dark wooden stand with glowing water & goldfish!
              pushSubBox('wood', x, y, z, 0.06, 0, 0.12, 0.94, 0.22, 0.88, lr, lg, lb, 0.08);
              pushSubBox(blockId, x, y, z, 0.08, 0.22, 0.14, 0.92, 0.90, 0.86, Math.min(1.15, lr + 0.22), Math.min(1.15, lg + 0.22), Math.min(1.15, lb + 0.22), 0.02);
              pushSubBox('stone', x, y, z, 0.06, 0.90, 0.12, 0.94, 0.97, 0.88, lr, lg, lb, 0.04);
            } else if (blockId === 'furn_broom') {
              // Cute 3D indoor broom (wooden handle + golden straw head)
              pushSubBox('wool_yellow', x, y, z, 0.30, 0, 0.42, 0.70, 0.26, 0.58, lr, lg, lb, 0.06);
              pushSubBox('wood', x, y, z, 0.45, 0.26, 0.45, 0.55, 1.0, 0.55, lr, lg, lb, 0.06);
            } else if (blockId === 'furn_bookshelf') {
              // Full cozy bookshelf block
              pushSubBox(blockId, x, y, z, 0.02, 0, 0.06, 0.98, 1.0, 0.94, lr, lg, lb, 0.06);
            } else if (blockId === 'furn_wall_clock') {
              // 4-way wall-mounted classic clock
              if (fDir === 0) pushSubBox(blockId, x, y, z, 0.18, 0.18, 0.86, 0.82, 0.82, 0.99, lr, lg, lb, 0.04);
              else if (fDir === 1) pushSubBox(blockId, x, y, z, 0.01, 0.18, 0.18, 0.14, 0.82, 0.82, lr, lg, lb, 0.04);
              else if (fDir === 2) pushSubBox(blockId, x, y, z, 0.18, 0.18, 0.01, 0.82, 0.82, 0.14, lr, lg, lb, 0.04);
              else pushSubBox(blockId, x, y, z, 0.86, 0.18, 0.18, 0.99, 0.82, 0.82, lr, lg, lb, 0.04);
            } else if (blockId === 'furn_floor_lamp') {
              // Cozy floor stand lamp with glowing warm lampshade!
              pushSubBox('stone', x, y, z, 0.30, 0, 0.30, 0.70, 0.08, 0.70, lr, lg, lb, 0.08);
              pushSubBox('stone', x, y, z, 0.45, 0.08, 0.45, 0.55, 0.68, 0.55, lr, lg, lb, 0.08);
              pushSubBox('lamp', x, y, z, 0.24, 0.66, 0.24, 0.76, 1.0, 0.76, 1.15, 1.12, 0.98, 0.02);
            } else if (blockId === 'furn_cushion') {
              // Soft low floor cushion
              pushSubBox(blockId, x, y, z, 0.12, 0, 0.12, 0.88, 0.24, 0.88, lr, lg, lb, 0.06);
            } else if (blockId === 'furn_flower_vase') {
              // Ceramic vase + colorful flower bouquet on top
              pushSubBox('wool_blue', x, y, z, 0.34, 0, 0.34, 0.66, 0.42, 0.66, lr, lg, lb, 0.06);
              pushSubBox('leaves', x, y, z, 0.30, 0.42, 0.30, 0.70, 0.64, 0.70, lr, lg, lb, 0.05);
              pushSubBox('wool_red', x, y, z, 0.28, 0.62, 0.38, 0.48, 0.80, 0.58, lr, lg, lb, 0.04);
              pushSubBox('wool_yellow', x, y, z, 0.50, 0.64, 0.32, 0.70, 0.84, 0.52, lr, lg, lb, 0.04);
            } else if (blockId === 'furn_home_fridge') {
              // Sleek home refrigerator
              pushSubBox(blockId, x, y, z, 0.08, 0, 0.08, 0.92, 1.0, 0.92, lr, lg, lb, 0.05);
            }
            continue;
          }

          if (blockId === 'subway_gate_closed' || blockId === 'subway_gate_open') {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const fDir = this.facings.get(`${x},${y},${z}`) || 0;
            const isEW = (fDir === 1 || fDir === 3); // passage goes along X; pedestals on Z sides
            const isOpen = blockId === 'subway_gate_open';
            if (isEW) {
              // Stainless pedestals on North (z=0..0.18) and South (z=0.82..1.0)
              pushSubBox(blockId, x, y, z, 0.05, 0, 0.0, 0.95, 1.02, 0.18, lr, lg, lb, 0.04);
              pushSubBox(blockId, x, y, z, 0.05, 0, 0.82, 0.95, 1.02, 1.0, lr, lg, lb, 0.04);
              // Glowing blue/green T-money NFC reader on top
              pushSubBox(isOpen ? 'btn_green' : 'btn_blue', x, y, z, 0.34, 1.02, 0.84, 0.66, 1.08, 0.98, 0.2, 0.8, 1.0, 0);
              if (!isOpen) {
                // Closed crimson-glass barrier flaps meeting in the center
                pushSubBox('btn_red', x, y, z, 0.44, 0.14, 0.18, 0.56, 0.86, 0.48, 0.8, 0.15, 0.15, 0.02);
                pushSubBox('btn_red', x, y, z, 0.44, 0.14, 0.52, 0.56, 0.86, 0.82, 0.8, 0.15, 0.15, 0.02);
              }
            } else {
              // Passage goes along Z; pedestals on West (x=0..0.18) and East (x=0.82..1.0)
              pushSubBox(blockId, x, y, z, 0.0, 0, 0.05, 0.18, 1.02, 0.95, lr, lg, lb, 0.04);
              pushSubBox(blockId, x, y, z, 0.82, 0, 0.05, 1.0, 1.02, 0.95, lr, lg, lb, 0.04);
              pushSubBox(isOpen ? 'btn_green' : 'btn_blue', x, y, z, 0.84, 1.02, 0.34, 0.98, 1.08, 0.66, 0.2, 0.8, 1.0, 0);
              if (!isOpen) {
                pushSubBox('btn_red', x, y, z, 0.18, 0.14, 0.44, 0.48, 0.86, 0.56, 0.8, 0.15, 0.15, 0.02);
                pushSubBox('btn_red', x, y, z, 0.52, 0.14, 0.44, 0.82, 0.86, 0.56, 0.8, 0.15, 0.15, 0.02);
              }
            }
            continue;
          }

          if (blockId === 'fire_hydrant') {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const fDir = this.facings.get(`${x},${y},${z}`) ?? 2;
            // Tall sleek Korean indoor fire hydrant cabinet + glowing red emergency alarm bell & push button on top!
            if (fDir === 0) {
              pushSubBox(blockId, x, y, z, 0.16, 0, 0.62, 0.84, 1.38, 0.98, lr, lg, lb, 0.05);
              pushSubBox('btn_red', x, y, z, 0.36, 1.08, 0.56, 0.64, 1.30, 0.64, 1.0, 0.25, 0.2, 0);
            } else if (fDir === 1) {
              pushSubBox(blockId, x, y, z, 0.02, 0, 0.16, 0.38, 1.38, 0.84, lr, lg, lb, 0.05);
              pushSubBox('btn_red', x, y, z, 0.36, 1.08, 0.36, 0.44, 1.30, 0.64, 1.0, 0.25, 0.2, 0);
            } else if (fDir === 2) {
              pushSubBox(blockId, x, y, z, 0.16, 0, 0.02, 0.84, 1.38, 0.38, lr, lg, lb, 0.05);
              pushSubBox('btn_red', x, y, z, 0.36, 1.08, 0.36, 0.64, 1.30, 0.44, 1.0, 0.25, 0.2, 0);
            } else {
              pushSubBox(blockId, x, y, z, 0.62, 0, 0.16, 0.98, 1.38, 0.84, lr, lg, lb, 0.05);
              pushSubBox('btn_red', x, y, z, 0.56, 1.08, 0.36, 0.64, 1.30, 0.64, 1.0, 0.25, 0.2, 0);
            }
            continue;
          }

          if (blockId.startsWith('btn_')) {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const fDir = this.facings.get(`${x},${y},${z}`) ?? 2;
            // Sleek wall-mounted push button (dark plate + raised colored cap)
            if (fDir === 0) {
              pushSubBox('stone', x, y, z, 0.26, 0.30, 0.90, 0.74, 0.70, 1.0, lr, lg, lb, 0.06);
              pushSubBox(blockId, x, y, z, 0.34, 0.38, 0.80, 0.66, 0.62, 0.90, lr, lg, lb, 0.02);
            } else if (fDir === 1) {
              pushSubBox('stone', x, y, z, 0.0, 0.30, 0.26, 0.10, 0.70, 0.74, lr, lg, lb, 0.06);
              pushSubBox(blockId, x, y, z, 0.10, 0.38, 0.34, 0.20, 0.62, 0.66, lr, lg, lb, 0.02);
            } else if (fDir === 2) {
              pushSubBox('stone', x, y, z, 0.26, 0.30, 0.0, 0.74, 0.70, 0.10, lr, lg, lb, 0.06);
              pushSubBox(blockId, x, y, z, 0.34, 0.38, 0.10, 0.66, 0.62, 0.20, lr, lg, lb, 0.02);
            } else {
              pushSubBox('stone', x, y, z, 0.90, 0.30, 0.26, 1.0, 0.70, 0.74, lr, lg, lb, 0.06);
              pushSubBox(blockId, x, y, z, 0.80, 0.38, 0.34, 0.90, 0.62, 0.66, lr, lg, lb, 0.02);
            }
            continue;
          }

          if (num === this.ladderNum) {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            // Wall-hugging Minecraft-style 3D wooden ladder (2 vertical side rails + 4 horizontal rungs!)
            // facing: 0=N(-Z, sticks to south wall z=0.92..1), 1=E(+X, west wall x=0..0.08), 2=S(+Z, north wall z=0..0.08), 3=W(-X, east wall x=0.92..1)
            let fDir = this.facings.get(`${x},${y},${z}`);
            if (fDir === undefined) {
              if (isOpaqueFast(x, y, z - 1)) fDir = 2;
              else if (isOpaqueFast(x, y, z + 1)) fDir = 0;
              else if (isOpaqueFast(x - 1, y, z)) fDir = 1;
              else if (isOpaqueFast(x + 1, y, z)) fDir = 3;
              else fDir = 2;
            }
            const rungs = [[0.12, 0.22], [0.36, 0.46], [0.60, 0.70], [0.84, 0.94]];
            if (fDir === 0) {
              pushSubBox('wood', x, y, z, 0.10, 0, 0.91, 0.22, 1, 0.99, lr, lg, lb, 0.06);
              pushSubBox('wood', x, y, z, 0.78, 0, 0.91, 0.90, 1, 0.99, lr, lg, lb, 0.06);
              for (const [ry0, ry1] of rungs) pushSubBox('planks', x, y, z, 0.22, ry0, 0.92, 0.78, ry1, 0.99, lr, lg, lb, 0.04);
            } else if (fDir === 1) {
              pushSubBox('wood', x, y, z, 0.01, 0, 0.10, 0.09, 1, 0.22, lr, lg, lb, 0.06);
              pushSubBox('wood', x, y, z, 0.01, 0, 0.78, 0.09, 1, 0.90, lr, lg, lb, 0.06);
              for (const [ry0, ry1] of rungs) pushSubBox('planks', x, y, z, 0.01, ry0, 0.22, 0.08, ry1, 0.78, lr, lg, lb, 0.04);
            } else if (fDir === 2) {
              pushSubBox('wood', x, y, z, 0.10, 0, 0.01, 0.22, 1, 0.09, lr, lg, lb, 0.06);
              pushSubBox('wood', x, y, z, 0.78, 0, 0.01, 0.90, 1, 0.09, lr, lg, lb, 0.06);
              for (const [ry0, ry1] of rungs) pushSubBox('planks', x, y, z, 0.22, ry0, 0.01, 0.78, ry1, 0.08, lr, lg, lb, 0.04);
            } else {
              pushSubBox('wood', x, y, z, 0.91, 0, 0.10, 0.99, 1, 0.22, lr, lg, lb, 0.06);
              pushSubBox('wood', x, y, z, 0.91, 0, 0.78, 0.99, 1, 0.90, lr, lg, lb, 0.06);
              for (const [ry0, ry1] of rungs) pushSubBox('planks', x, y, z, 0.92, ry0, 0.22, 0.99, ry1, 0.78, lr, lg, lb, 0.04);
            }
            continue;
          }

          if (blockId.startsWith('rail_')) {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const fDir = this.facings.get(`${x},${y},${z}`) || 0;
            // Helper to draw a track segment along North/South (Z) or East/West (X)
            const drawNS = (z0, z1) => {
              for (let tz = z0 + 0.12; tz < z1 - 0.05; tz += 0.25) {
                pushSubBox('wood', x, y, z, 0.12, 0, tz, 0.88, 0.04, Math.min(z1, tz + 0.10), lr, lg, lb, 0.06);
              }
              pushSubBox('stone', x, y, z, 0.18, 0.04, z0, 0.28, 0.10, z1, lr, lg, lb, 0.04);
              pushSubBox('stone', x, y, z, 0.72, 0.04, z0, 0.82, 0.10, z1, lr, lg, lb, 0.04);
            };
            const drawEW = (x0, x1) => {
              for (let tx = x0 + 0.12; tx < x1 - 0.05; tx += 0.25) {
                pushSubBox('wood', x, y, z, tx, 0, 0.12, Math.min(x1, tx + 0.10), 0.04, 0.88, lr, lg, lb, 0.06);
              }
              pushSubBox('stone', x, y, z, x0, 0.04, 0.18, x1, 0.10, 0.28, lr, lg, lb, 0.04);
              pushSubBox('stone', x, y, z, x0, 0.04, 0.72, x1, 0.10, 0.82, lr, lg, lb, 0.04);
            };
            if (blockId === 'rail_up' || blockId === 'rail_down') {
              // 4-step inclined slope rail rising (rail_up) or descending (rail_down) along fDir!
              const climbDir = blockId === 'rail_up' ? fDir : ((fDir + 2) & 3);
              for (let s = 0; s < 4; s++) {
                const y0 = s * 0.25, y1 = y0 + 0.12;
                const t0 = s * 0.25, t1 = t0 + 0.25;
                if (climbDir === 0) { // rises toward North (-Z: z goes 1 -> 0)
                  const z0 = 1 - t1, z1 = 1 - t0;
                  pushSubBox('wood', x, y, z, 0.12, y0, z0, 0.88, y0 + 0.06, z1, lr, lg, lb, 0.06);
                  pushSubBox('stone', x, y, z, 0.18, y0 + 0.06, z0, 0.28, y1, z1, lr, lg, lb, 0.04);
                  pushSubBox('stone', x, y, z, 0.72, y0 + 0.06, z0, 0.82, y1, z1, lr, lg, lb, 0.04);
                } else if (climbDir === 1) { // rises toward East (+X: x goes 0 -> 1)
                  pushSubBox('wood', x, y, z, t0, y0, 0.12, t1, y0 + 0.06, 0.88, lr, lg, lb, 0.06);
                  pushSubBox('stone', x, y, z, t0, y0 + 0.06, 0.18, t1, y1, 0.28, lr, lg, lb, 0.04);
                  pushSubBox('stone', x, y, z, t0, y0 + 0.06, 0.72, t1, y1, 0.82, lr, lg, lb, 0.04);
                } else if (climbDir === 2) { // rises toward South (+Z: z goes 0 -> 1)
                  pushSubBox('wood', x, y, z, 0.12, y0, t0, 0.88, y0 + 0.06, t1, lr, lg, lb, 0.06);
                  pushSubBox('stone', x, y, z, 0.18, y0 + 0.06, t0, 0.28, y1, t1, lr, lg, lb, 0.04);
                  pushSubBox('stone', x, y, z, 0.72, y0 + 0.06, t0, 0.82, y1, t1, lr, lg, lb, 0.04);
                } else { // rises toward West (-X: x goes 1 -> 0)
                  const x0 = 1 - t1, x1 = 1 - t0;
                  pushSubBox('wood', x, y, z, x0, y0, 0.12, x1, y0 + 0.06, 0.88, lr, lg, lb, 0.06);
                  pushSubBox('stone', x, y, z, x0, y0 + 0.06, 0.18, x1, y1, 0.28, lr, lg, lb, 0.04);
                  pushSubBox('stone', x, y, z, x0, y0 + 0.06, 0.72, x1, y1, 0.82, lr, lg, lb, 0.04);
                }
              }
            } else if (blockId === 'rail_signal') {
              // Tall railway traffic signal post (pole + dark housing + glowing Red & Green lights!)
              pushSubBox('stone', x, y, z, 0.42, 0, 0.42, 0.58, 1.15, 0.58, lr, lg, lb, 0.08);
              pushSubBox('coal_ore', x, y, z, 0.30, 1.10, 0.30, 0.70, 1.95, 0.70, lr, lg, lb, 0.05);
              pushSubBox('btn_red', x, y, z, 0.36, 1.58, 0.26, 0.64, 1.84, 0.74, 1.0, 0.2, 0.2, 0);
              pushSubBox('btn_green', x, y, z, 0.36, 1.20, 0.26, 0.64, 1.46, 0.74, 0.2, 1.0, 0.3, 0);
            } else if (blockId === 'rail_gate_open' || blockId === 'rail_gate_closed') {
              // Automatic Railway Crossing Barrier Gate (yellow-black base + raising/lowering red-white boom arm!)
              pushSubBox('wool_yellow', x, y, z, 0.28, 0, 0.28, 0.72, 0.45, 0.72, lr, lg, lb, 0.08);
              pushSubBox('coal_ore', x, y, z, 0.32, 0.45, 0.32, 0.68, 0.92, 0.68, lr, lg, lb, 0.06);
              const closed = blockId === 'rail_gate_closed';
              pushSubBox(closed ? 'btn_red' : 'btn_yellow', x, y, z, 0.38, 0.92, 0.38, 0.62, 1.14, 0.62, closed ? 1.1 : 0.5, closed ? 0.15 : 0.5, 0.1, 0);
              if (closed) {
                // Lowered horizontal red-white striped barrier arm extending 2.6 blocks across the crossing!
                for (let s = 0; s < 5; s++) {
                  const col = (s % 2 === 0) ? 'wool_red' : 'wool_white';
                  const a0 = 0.5 + s * 0.45, a1 = a0 + 0.45;
                  if (fDir === 0 || fDir === 2) pushSubBox(col, x, y, z, a0, 0.68, 0.44, a1, 0.84, 0.56, lr, lg, lb, 0.02);
                  else pushSubBox(col, x, y, z, 0.44, 0.68, a0, 0.56, 0.84, a1, lr, lg, lb, 0.02);
                }
              } else {
                // Raised upright vertical barrier arm (players & cars pass freely!)
                for (let s = 0; s < 5; s++) {
                  const col = (s % 2 === 0) ? 'wool_red' : 'wool_white';
                  const y0 = 0.80 + s * 0.40, y1 = y0 + 0.40;
                  pushSubBox(col, x, y, z, 0.44, y0, 0.44, 0.56, y1, 0.56, lr, lg, lb, 0.02);
                }
              }
            } else if (blockId === 'rail_straight' || blockId === 'rail_card_red' || blockId === 'rail_card_yellow' || blockId === 'rail_card_green') {
              if (fDir === 0 || fDir === 2) drawNS(0, 1);
              else drawEW(0, 1);
              if (blockId === 'rail_card_red') {
                pushSubBox('wool_red', x, y, z, 0.28, 0.04, 0.22, 0.72, 0.11, 0.78, Math.max(lr, 0.6), lg, lb, 0);
              } else if (blockId === 'rail_card_yellow') {
                pushSubBox('wool_yellow', x, y, z, 0.28, 0.04, 0.22, 0.72, 0.11, 0.78, Math.max(lr, 0.6), Math.max(lg, 0.5), lb, 0);
              } else if (blockId === 'rail_card_green') {
                pushSubBox('btn_green', x, y, z, 0.28, 0.04, 0.22, 0.72, 0.11, 0.78, lr, Math.max(lg, 0.6), lb, 0);
              }
            } else if (blockId === 'rail_cross') {
              drawNS(0, 1);
              drawEW(0, 1);
            } else if (blockId === 'rail_curve') {
              // 0: N<->E, 1: E<->S, 2: S<->W, 3: W<->N
              if (fDir === 0) { drawNS(0, 0.65); drawEW(0.35, 1); }
              else if (fDir === 1) { drawEW(0.35, 1); drawNS(0.35, 1); }
              else if (fDir === 2) { drawNS(0.35, 1); drawEW(0, 0.65); }
              else { drawEW(0, 0.65); drawNS(0, 0.65); }
            } else if (blockId === 'rail_branch' || blockId === 'rail_branch_turn' || blockId === 'rail_xbranch' || blockId === 'rail_xbranch_turn') {
              const isX = blockId.startsWith('rail_xbranch');
              if (isX) {
                // X-branch: full 4-way switchable tracks
                drawNS(0, 1);
                drawEW(0, 1);
              } else {
                // T-branch: crossbar (Left <-> Right) + stem from rear ((fDir + 2) & 3)
                if (fDir === 0 || fDir === 2) drawEW(0, 1);
                else drawNS(0, 1);
                const rear = (fDir + 2) & 3;
                if (rear === 0) drawNS(0, 0.65);
                else if (rear === 1) drawEW(0.35, 1);
                else if (rear === 2) drawNS(0.35, 1);
                else drawEW(0, 0.65);
              }
              // Rotated center L (Blue) / R (Green) indicator plate oriented upright along fDir!
              const x0 = 0.26, y0 = 0.08, z0 = 0.26, x1 = 0.74, y1 = 0.16, z1 = 0.74;
              for (let f = 0; f < 6; f++) {
                const face = FACES[f];
                const buf = getBucket(blockId, face.faceKind);
                const base = buf.positions.length / 3;
                for (let i = 0; i < 4; i++) {
                  const c = face.corners[i];
                  buf.positions.push(x + (c[0] ? x1 : x0), y + (c[1] ? y1 : y0), z + (c[2] ? z1 : z0));
                  buf.normals.push(face.dir[0], face.dir[1], face.dir[2]);
                  const uv = (f === 2) ? UVS[(i + fDir) & 3] : UVS[i];
                  buf.uvs.push(uv[0], uv[1]);
                  buf.lights.push(Math.max(lr, 0.45), Math.max(lg, 0.45), Math.max(lb, 0.45));
                  buf.aoDarks.push(0);
                }
                buf.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
              }
            }
            continue;
          }

          if (blockId === 'sign_fixed') {
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const fDir = this.facings.get(`${x},${y},${z}`) ?? 2;
            // Fixed directional wooden signpost (post + flat board oriented by facing)
            pushSubBox('wood', x, y, z, 0.44, 0, 0.44, 0.56, 0.48, 0.56, lr, lg, lb, 0.08);
            if (fDir === 0 || fDir === 2) {
              pushSubBox('planks', x, y, z, 0.06, 0.46, 0.44, 0.94, 0.96, 0.56, lr, lg, lb, 0.05);
            } else {
              pushSubBox('planks', x, y, z, 0.44, 0.46, 0.06, 0.56, 0.96, 0.94, lr, lg, lb, 0.05);
            }
            continue;
          }

          if (num === this.fuseNum || num === this.wireNum) {
            // Flat ground-hugging gunpowder fuse cord / redstone wire
            const buf = getBucket(blockId, 'top');
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const base = buf.positions.length / 3;
            const fy = y + 0.045;
            buf.positions.push(
              x, fy, z + 1,
              x + 1, fy, z + 1,
              x + 1, fy, z,
              x, fy, z
            );
            for (let i = 0; i < 4; i++) {
              buf.normals.push(0, 1, 0);
              buf.uvs.push(UVS[i][0], UVS[i][1]);
              buf.lights.push(lr, lg, lb);
              buf.aoDarks.push(0);
            }
            buf.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
            continue;
          }

          if (this.crossNums.has(num)) {
            const buf = getBucket(blockId, 'side');
            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const pIdx = this._padIdx(x - minPX, y, z - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }
            const quads = [
              [[0.15, 0, 0.15], [0.85, 0, 0.85], [0.85, 0.92, 0.85], [0.15, 0.92, 0.15]],
              [[0.85, 0, 0.15], [0.15, 0, 0.85], [0.15, 0.92, 0.85], [0.85, 0.92, 0.15]]
            ];
            for (const q of quads) {
              const base = buf.positions.length / 3;
              for (let i = 0; i < 4; i++) {
                buf.positions.push(x + q[i][0], y + q[i][1], z + q[i][2]);
                buf.normals.push(0, 1, 0);
                buf.uvs.push(UVS[i][0], UVS[i][1]);
                buf.lights.push(lr, lg, lb);
                buf.aoDarks.push(0.05);
              }
              buf.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
            }
            continue;
          }

          const selfTrans = this.transparentNum[num] === 1;
          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            const dx = face.dir[0], dy = face.dir[1], dz = face.dir[2];
            const nx = x + dx;
            const ny = y + dy;
            const nz = z + dz;

            let nNum;
            if (cData && nx >= baseX && nx < baseX + CHUNK_SIZE && nz >= baseZ && nz < baseZ + CHUNK_SIZE && ny >= minY && ny <= maxY) {
              nNum = cData[this._chunkLocalIdx(nx - baseX, ny, nz - baseZ)];
            } else {
              nNum = this.getNum(nx, ny, nz);
            }

            if (nNum !== 0) {
              const nTrans = this.transparentNum[nNum] === 1;
              if (!nTrans) continue;
              if (selfTrans && nNum === num) continue;
            }

            let lr = 0, lg = 0, lb = 0;
            if (hasLight) {
              const cy = ny < minY ? minY : (ny > maxY ? maxY : ny);
              const pIdx = this._padIdx(nx - minPX, cy, nz - minPZ);
              lr = padR[pIdx]; lg = padG[pIdx]; lb = padB[pIdx];
            }

            const buf = getBucket(blockId, face.faceKind);
            const base = buf.positions.length / 3;
            const ao4 = [0, 0, 0, 0];
            for (let i = 0; i < 4; i++) {
              const c = face.corners[i];
              buf.positions.push(x + c[0], y + c[1], z + c[2]);
              buf.normals.push(dx, dy, dz);
              buf.uvs.push(UVS[i][0], UVS[i][1]);
              buf.lights.push(lr, lg, lb);

              // Smooth Minecraft-style Vertex Ambient Occlusion (0.0 = bright, 0.42 = deep corner shadow)
              let aoDark = 0;
              if (!selfTrans) {
                const ox = c[0] ? 1 : -1;
                const oy = c[1] ? 1 : -1;
                const oz = c[2] ? 1 : -1;
                let s1, s2, cr;
                if (dx !== 0) {
                  s1 = isOpaqueFast(nx, y + oy, z) ? 1 : 0;
                  s2 = isOpaqueFast(nx, y, z + oz) ? 1 : 0;
                  cr = isOpaqueFast(nx, y + oy, z + oz) ? 1 : 0;
                } else if (dy !== 0) {
                  s1 = isOpaqueFast(x + ox, ny, z) ? 1 : 0;
                  s2 = isOpaqueFast(x, ny, z + oz) ? 1 : 0;
                  cr = isOpaqueFast(x + ox, ny, z + oz) ? 1 : 0;
                } else {
                  s1 = isOpaqueFast(x + ox, y, nz) ? 1 : 0;
                  s2 = isOpaqueFast(x, y + oy, nz) ? 1 : 0;
                  cr = isOpaqueFast(x + ox, y + oy, nz) ? 1 : 0;
                }
                const occ = (s1 && s2) ? 3 : (s1 + s2 + cr);
                aoDark = occ * 0.135;
              }
              ao4[i] = aoDark;
              buf.aoDarks.push(aoDark);
            }
            // Flip quad diagonal when AO favors it (eliminates shading artifacts)
            if (ao4[0] + ao4[2] > ao4[1] + ao4[3]) {
              buf.indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
            } else {
              buf.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
            }
          }
        }
      }
    }

    const group = new THREE.Group();
    for (const buf of buckets.values()) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
      geo.setAttribute('aBlockLight', new THREE.Float32BufferAttribute(buf.lights, 3));
      geo.setAttribute('aAoDark', new THREE.Float32BufferAttribute(buf.aoDarks, 1));
      geo.setIndex(buf.indices);
      const mat = this.textures.getFaceMaterial(buf.blockId, buf.faceKind);
      const mesh = new THREE.Mesh(geo, mat);
      if (buf.blockId === 'water') mesh.renderOrder = 2;
      group.add(mesh);
    }
    this.chunkGroups.set(ck, group);
    this.worldGroup.add(group);
  }

  raycast(origin, direction, maxDist = 7, includeWater = false) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const stepX = direction.x > 0 ? 1 : (direction.x < 0 ? -1 : 0);
    const stepY = direction.y > 0 ? 1 : (direction.y < 0 ? -1 : 0);
    const stepZ = direction.z > 0 ? 1 : (direction.z < 0 ? -1 : 0);
    const tDeltaX = stepX !== 0 ? Math.abs(1 / direction.x) : Infinity;
    const tDeltaY = stepY !== 0 ? Math.abs(1 / direction.y) : Infinity;
    const tDeltaZ = stepZ !== 0 ? Math.abs(1 / direction.z) : Infinity;
    let tMaxX = stepX > 0 ? (x + 1 - origin.x) * tDeltaX : (stepX < 0 ? (origin.x - x) * tDeltaX : Infinity);
    let tMaxY = stepY > 0 ? (y + 1 - origin.y) * tDeltaY : (stepY < 0 ? (origin.y - y) * tDeltaY : Infinity);
    let tMaxZ = stepZ > 0 ? (z + 1 - origin.z) * tDeltaZ : (stepZ < 0 ? (origin.z - z) * tDeltaZ : Infinity);

    let dist = 0, nx = 0, ny = 0, nz = 0;
    const waterNum = this.idToNum['water'] || -1;

    while (dist <= maxDist) {
      const num = this.getNum(x, y, z);
      if (num !== 0 && (includeWater || num !== waterNum) && !((num === this.stealthBeaconNum || num === this.npcBeaconNum || num === this.warpBeaconNum) && !this.showAdminBlocks)) {
        return { x, y, z, block: this.numToId[num], placeX: x + nx, placeY: y + ny, placeZ: z + nz };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        dist = tMaxX; tMaxX += tDeltaX; x += stepX; nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        dist = tMaxY; tMaxY += tDeltaY; y += stepY; nx = 0; ny = -stepY; nz = 0;
      } else {
        dist = tMaxZ; tMaxZ += tDeltaZ; z += stepZ; nx = 0; ny = 0; nz = -stepZ;
      }
    }
    return null;
  }

  updateBrushPreview(positions) {
    if (!positions || positions.length === 0) {
      for (const b of this.brushBoxes) b.visible = false;
      return;
    }
    for (let i = 0; i < this.brushBoxes.length; i++) {
      if (i < positions.length) {
        const p = positions[i];
        this.brushBoxes[i].position.set(p.x + 0.5, p.y + 0.5, p.z + 0.5);
        this.brushBoxes[i].visible = true;
      } else {
        this.brushBoxes[i].visible = false;
      }
    }
  }

  updateHighlight(hit, miningProgress = 0) {
    if (hit) {
      this.highlightBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      this.highlightBox.visible = true;
      if (miningProgress > 0.01 && this.textures.crackTextures?.length) {
        const stage = Math.min(9, Math.floor(miningProgress * 10));
        if (stage !== this._lastCrackStage) {
          this._lastCrackStage = stage;
          this.crackMat.map = this.textures.crackTextures[stage];
          this.crackMat.needsUpdate = true;
        }
        this.crackBox.position.copy(this.highlightBox.position);
        this.crackBox.visible = true;
      } else {
        this._lastCrackStage = -1;
        this.crackBox.visible = false;
      }
    } else {
      this._lastCrackStage = -1;
      this.highlightBox.visible = false;
      this.crackBox.visible = false;
    }
  }

  spawnBreakParticles(x, y, z, blockId, count = 12) {
    if (!this.particlesEnabled) return;
    const mat = this.textures.getFaceMaterial(blockId, 'side');
    if (!mat) return;
    const MAX_PARTICLES = 140;
    const toSpawn = Math.min(count, Math.max(0, MAX_PARTICLES - this.particles.length));
    for (let i = 0; i < toSpawn; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 1.8 + Math.random() * 3.2,
        vz: (Math.random() - 0.5) * 4.2,
        life: 0.45 + Math.random() * 0.35
      });
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
      p.mesh.scale.setScalar(Math.min(1, p.life * 2.5));
    }
  }
}

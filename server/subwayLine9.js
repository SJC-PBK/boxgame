// Seoul Metro Line 9 Circular Underground Express Loop (Y = 13 platform, Y = 14 track)
// Connects 6 Major Landmarks & Hubs with zero basement/Line-2 collision:
// 1. 🏯 광화문역 (-140, -80)
// 2. 🗼 N서울타워역 (0, -80)
// 3. 🏛️ 중앙광장역 (0, 16)
// 4. 🗼 롯데월드타워역 (0, 155)
// 5. 🏫 행복센터역 (-75, 155)
// 6. 🏟️ 월드컵경기장역 (-150, 155)

export const L9_PLAT_Y = 13;
export const L9_TRACK_Y = 14;
export const L9_MIN_X = -150;
export const L9_MAX_X = 0;
export const L9_MIN_Z = -80;
export const L9_MAX_Z = 155;

export const L9_STATIONS = [
  { id: 'l9_gwang',   name: '광화문역',       axis: 'x', cx: -135, cz: L9_MIN_Z, entX: -135, entZ: -66, surfY: 36 },
  { id: 'l9_namsan',  name: 'N서울타워역',    axis: 'x', cx: -12,  cz: L9_MIN_Z, entX: -12,  entZ: -92, surfY: 36 },
  { id: 'l9_plaza',   name: '중앙광장역',     axis: 'z', cx: L9_MAX_X, cz: 22,   entX: 12,   entZ: 22,  surfY: 36 },
  { id: 'l9_lotte',   name: '롯데월드타워역', axis: 'x', cx: -12,  cz: L9_MAX_Z, entX: -12,  entZ: 136, surfY: 36 },
  { id: 'l9_center',  name: '행복센터역',     axis: 'x', cx: -75,  cz: L9_MAX_Z, entX: -75,  entZ: 136, surfY: 36 },
  { id: 'l9_stadium', name: '월드컵경기장역', axis: 'x', cx: -138, cz: L9_MAX_Z, entX: -138, entZ: 136, surfY: 36 }
];

export function stampSubwayLine9(store) {
  let count = 0;
  const set = (x, y, z, id, facing = null) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'SubwayL9');
    if (facing !== null) store.setFacing(x, y, z, facing);
    if (id) count++;
  };
  const fill = (x1, y1, z1, x2, y2, z2, id) => {
    const aX = Math.min(x1, x2), bX = Math.max(x1, x2);
    const aY = Math.min(y1, y2), bY = Math.max(y1, y2);
    const aZ = Math.min(z1, z2), bZ = Math.max(z1, z2);
    for (let y = aY; y <= bY; y++)
      for (let x = aX; x <= bX; x++)
        for (let z = aZ; z <= bZ; z++)
          set(x, y, z, id);
  };
  const addSign = (x, y, z, text, facing = 2) => {
    set(x, y, z, 'sign_fixed', facing);
    store.signs[`${x},${y},${z}`] = { x, y, z, text, author: 'System', fixed: true, facing };
  };

  // 1. Excavate Rectangular Closed Underground Tunnel Loop (Y = 13..18)
  // North tunnel (Z = -80, X = -150..0) & South tunnel (Z = 155, X = -150..0)
  for (const tz of [L9_MIN_Z, L9_MAX_Z]) {
    fill(L9_MIN_X - 2, L9_PLAT_Y, tz - 2, L9_MAX_X + 2, L9_PLAT_Y + 5, tz + 2, 'stone');
    fill(L9_MIN_X - 1, L9_PLAT_Y + 1, tz - 1, L9_MAX_X + 1, L9_PLAT_Y + 4, tz + 1, null);
    fill(L9_MIN_X - 1, L9_PLAT_Y, tz - 1, L9_MAX_X + 1, L9_PLAT_Y, tz + 1, 'cobble');
    for (let x = L9_MIN_X + 1; x < L9_MAX_X; x++) {
      set(x, L9_TRACK_Y, tz, 'rail_straight', 1);
      if (x % 10 === 0) set(x, L9_PLAT_Y + 4, tz, 'lamp');
    }
  }
  // East tunnel (X = 0, Z = -80..155) & West tunnel (X = -150, Z = -80..155)
  for (const tx of [L9_MIN_X, L9_MAX_X]) {
    fill(tx - 2, L9_PLAT_Y, L9_MIN_Z - 2, tx + 2, L9_PLAT_Y + 5, L9_MAX_Z + 2, 'stone');
    fill(tx - 1, L9_PLAT_Y + 1, L9_MIN_Z - 1, tx + 1, L9_PLAT_Y + 4, L9_MAX_Z + 1, null);
    fill(tx - 1, L9_PLAT_Y, L9_MIN_Z - 1, tx + 1, L9_PLAT_Y, L9_MAX_Z + 1, 'cobble');
    for (let z = L9_MIN_Z + 1; z < L9_MAX_Z; z++) {
      set(tx, L9_TRACK_Y, z, 'rail_straight', 0);
      if (z % 10 === 0) set(tx, L9_PLAT_Y + 4, z, 'lamp');
    }
  }
  // 4 Corner Curves
  set(L9_MIN_X, L9_TRACK_Y, L9_MIN_Z, 'rail_curve', 1);
  set(L9_MAX_X, L9_TRACK_Y, L9_MIN_Z, 'rail_curve', 2);
  set(L9_MAX_X, L9_TRACK_Y, L9_MAX_Z, 'rail_curve', 3);
  set(L9_MIN_X, L9_TRACK_Y, L9_MAX_Z, 'rail_curve', 0);

  // 2. Build 6 Underground Stations with Platform, PSDs, T-Money Ticket Gates & Ground Entrance Stairwell!
  for (const st of L9_STATIONS) {
    if (st.axis === 'x') {
      // Side platform on the interior side of the loop (North stations -> South +Z; South stations -> North -Z)
      const dirZ = st.cz === L9_MIN_Z ? 1 : -1;
      const pZ1 = st.cz + dirZ * 2;
      const pZ2 = st.cz + dirZ * 7;
      const zMin = Math.min(pZ1, pZ2), zMax = Math.max(pZ1, pZ2);

      // Platform hall
      fill(st.cx - 9, L9_PLAT_Y, zMin - 1, st.cx + 9, L9_PLAT_Y + 5, zMax + 1, 'stone');
      fill(st.cx - 8, L9_PLAT_Y + 1, zMin, st.cx + 8, L9_PLAT_Y + 4, zMax, null);
      fill(st.cx - 8, L9_PLAT_Y, zMin, st.cx + 8, L9_PLAT_Y, zMax, 'wool_white');
      // Open tunnel-facing side
      fill(st.cx - 8, L9_PLAT_Y + 1, st.cz + dirZ, st.cx + 8, L9_PLAT_Y + 4, st.cz + dirZ, null);
      // Yellow safety line & PSDs
      const psdZ = st.cz + dirZ * 2;
      const psdFacing = dirZ > 0 ? 0 : 2;
      for (let x = st.cx - 7; x <= st.cx + 7; x++) {
        set(x, L9_PLAT_Y, psdZ, 'wool_yellow');
        set(x, L9_PLAT_Y + 3, psdZ, 'wool_yellow');
        const isDoor = Math.abs(x - st.cx) <= 4 && (x - st.cx) % 2 === 0;
        set(x, L9_PLAT_Y + 1, psdZ, isDoor ? 'psd_closed' : 'glass', psdFacing);
        set(x, L9_PLAT_Y + 2, psdZ, isDoor ? 'psd_closed' : 'glass', psdFacing);
      }
      for (let x = st.cx - 6; x <= st.cx + 6; x += 4) set(x, L9_PLAT_Y + 4, st.cz + dirZ * 4, 'lamp');

      // T-Money Ticket Gate Row at pZ2 - dirZ
      const gateZ = pZ2 - dirZ;
      for (let x = st.cx - 4; x <= st.cx + 4; x++) {
        if (x === st.cx - 1 || x === st.cx + 1) set(x, L9_PLAT_Y + 1, gateZ, 'subway_gate_closed', 0);
        else set(x, L9_PLAT_Y + 1, gateZ, 'glass');
      }
      addSign(st.cx, L9_PLAT_Y + 3, st.cz + dirZ * 4, `🚇 9호선 ${st.name}\n서울 순환 급행열차 자동 운행`, psdFacing);

      // Vertical Access Stairwell + Ladder/Escalator Shaft up to Ground Entrance (entX, surfY, entZ)
      // Build a clean staircase & glowing glass canopy directly above platform back wall!
      const shaftX = st.cx;
      const shaftZ = pZ2;
      fill(shaftX - 2, L9_PLAT_Y + 1, shaftZ - 1, shaftX + 2, st.surfY + 4, shaftZ + 1, 'stone');
      fill(shaftX - 1, L9_PLAT_Y + 1, shaftZ, shaftX + 1, st.surfY + 3, shaftZ, null);
      // Opening into platform hall
      fill(shaftX - 1, L9_PLAT_Y + 1, shaftZ - dirZ, shaftX + 1, L9_PLAT_Y + 3, shaftZ - dirZ, null);
      // Dual climbing ladders + glowing lamps all the way from platform (Y=14) to surface (Y=36)
      for (let y = L9_PLAT_Y + 1; y <= st.surfY; y++) {
        set(shaftX - 1, y, shaftZ, 'ladder', 2);
        set(shaftX + 1, y, shaftZ, 'ladder', 2);
        if (y % 5 === 0) set(shaftX, y, shaftZ + dirZ, 'lamp');
      }
      // Surface Glass Metro Entrance Pavilion
      fill(shaftX - 2, st.surfY, shaftZ - 2, shaftX + 2, st.surfY, shaftZ + 2, 'cobble');
      fill(shaftX - 1, st.surfY, shaftZ, shaftX + 1, st.surfY, shaftZ, null);
      for (let y = st.surfY + 1; y <= st.surfY + 3; y++) {
        set(shaftX - 2, y, shaftZ - 2, 'wool_yellow');
        set(shaftX + 2, y, shaftZ - 2, 'wool_yellow');
        set(shaftX - 2, y, shaftZ + 2, 'wool_yellow');
        set(shaftX + 2, y, shaftZ + 2, 'wool_yellow');
      }
      fill(shaftX - 2, st.surfY + 4, shaftZ - 2, shaftX + 2, st.surfY + 4, shaftZ + 2, 'glass');
      addSign(shaftX, st.surfY + 3, shaftZ - dirZ * 2, `🚇 9호선 ${st.name} 출입구\n▼ 사다리로 지하 승강장 이동`, dirZ > 0 ? 0 : 2);
    } else {
      // Axis 'z' (중앙광장역 at X = 0, Z = 22): platform on East (+X) side X = 2..7
      const pX1 = st.cx + 2, pX2 = st.cx + 7;
      fill(pX1 - 1, L9_PLAT_Y, st.cz - 9, pX2 + 1, L9_PLAT_Y + 5, st.cz + 9, 'stone');
      fill(pX1, L9_PLAT_Y + 1, st.cz - 8, pX2, L9_PLAT_Y + 4, st.cz + 8, null);
      fill(pX1, L9_PLAT_Y, st.cz - 8, pX2, L9_PLAT_Y, st.cz + 8, 'wool_white');
      fill(st.cx + 1, L9_PLAT_Y + 1, st.cz - 8, st.cx + 1, L9_PLAT_Y + 4, st.cz + 8, null);
      for (let z = st.cz - 7; z <= st.cz + 7; z++) {
        set(pX1, L9_PLAT_Y, z, 'wool_yellow');
        set(pX1, L9_PLAT_Y + 3, z, 'wool_yellow');
        const isDoor = Math.abs(z - st.cz) <= 4 && (z - st.cz) % 2 === 0;
        set(pX1, L9_PLAT_Y + 1, z, isDoor ? 'psd_closed' : 'glass', 3);
        set(pX1, L9_PLAT_Y + 2, z, isDoor ? 'psd_closed' : 'glass', 3);
      }
      for (let z = st.cz - 6; z <= st.cz + 6; z += 4) set(st.cx + 4, L9_PLAT_Y + 4, z, 'lamp');
      for (let z = st.cz - 3; z <= st.cz + 3; z++) {
        if (z === st.cz - 1 || z === st.cz + 1) set(pX2 - 1, L9_PLAT_Y + 1, z, 'subway_gate_closed', 1);
        else set(pX2 - 1, L9_PLAT_Y + 1, z, 'glass');
      }
      addSign(st.cx + 4, L9_PLAT_Y + 3, st.cz, `🚇 9호선 ${st.name}\n서울 순환 급행열차 자동 운행`, 3);

      // Vertical access shaft up to surface near Central Plaza (X=7, Z=22)
      const shaftX = pX2, shaftZ = st.cz;
      fill(shaftX - 1, L9_PLAT_Y + 1, shaftZ - 2, shaftX + 1, st.surfY + 4, shaftZ + 2, 'stone');
      fill(shaftX, L9_PLAT_Y + 1, shaftZ - 1, shaftX, st.surfY + 3, shaftZ + 1, null);
      fill(shaftX - 1, L9_PLAT_Y + 1, shaftZ - 1, shaftX - 1, L9_PLAT_Y + 3, shaftZ + 1, null);
      for (let y = L9_PLAT_Y + 1; y <= st.surfY; y++) {
        set(shaftX, y, shaftZ - 1, 'ladder', 1);
        set(shaftX, y, shaftZ + 1, 'ladder', 1);
        if (y % 5 === 0) set(shaftX + 1, y, shaftZ, 'lamp');
      }
      fill(shaftX - 2, st.surfY, shaftZ - 2, shaftX + 2, st.surfY, shaftZ + 2, 'cobble');
      fill(shaftX, st.surfY, shaftZ - 1, shaftX, st.surfY, shaftZ + 1, null);
      for (let y = st.surfY + 1; y <= st.surfY + 3; y++) {
        set(shaftX - 2, y, shaftZ - 2, 'wool_yellow');
        set(shaftX + 2, y, shaftZ - 2, 'wool_yellow');
        set(shaftX - 2, y, shaftZ + 2, 'wool_yellow');
        set(shaftX + 2, y, shaftZ + 2, 'wool_yellow');
      }
      fill(shaftX - 2, st.surfY + 4, shaftZ - 2, shaftX + 2, st.surfY + 4, shaftZ + 2, 'glass');
      addSign(shaftX - 2, st.surfY + 3, shaftZ, `🚇 9호선 ${st.name} 출입구\n▼ 사다리로 지하 승강장 이동`, 3);
    }
  }

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');
  return count;
}

// Underground Pedestrian Transfer Tunnel connecting Line 2 (1역 초원중앙역, X=98, Y=21, Z=-80)
// directly to Line 9 (N서울타워역, X=-4, Y=13, Z=-80) so all 8 stations are seamlessly connected!
export function stampLine2ToLine9Transfer(store) {
  let count = 0;
  const set = (x, y, z, id, facing = null) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'SubwayTransfer');
    if (facing !== null) store.setFacing(x, y, z, facing);
    if (id) count++;
  };
  const fill = (x1, y1, z1, x2, y2, z2, id) => {
    const aX = Math.min(x1, x2), bX = Math.max(x1, x2);
    const aY = Math.min(y1, y2), bY = Math.max(y1, y2);
    const aZ = Math.min(z1, z2), bZ = Math.max(z1, z2);
    for (let y = aY; y <= bY; y++)
      for (let x = aX; x <= bX; x++)
        for (let z = aZ; z <= bZ; z++)
          set(x, y, z, id);
  };
  const addSign = (x, y, z, text, facing = 2) => {
    set(x, y, z, 'sign_fixed', facing);
    store.signs[`${x},${y},${z}`] = { x, y, z, text, author: 'System', fixed: true, facing };
  };

  // Horizontal transfer corridor along Z = -74..-71 (just south of Line 2 West Turnaround, clear of all tracks!)
  // Connects Line 2 Station 1 B2 Platform (X=99, Y=21) -> stairs down X=90..97 (Y=21->13) -> long lit corridor X=-4..89 (Y=13) -> Line 9 N서울타워역 (X=-4, Y=13, Z=-74)!
  const TZ = -73;
  // 1. Main level Y=13 corridor (X = -4..89, Z = TZ-2..TZ+2)
  fill(-4, 13, TZ - 2, 89, 17, TZ + 2, 'stone');
  fill(-4, 14, TZ - 1, 89, 16, TZ + 1, null);
  fill(-4, 13, TZ - 1, 89, 13, TZ + 1, 'wool_white');
  for (let x = -3; x <= 88; x++) {
    set(x, 13, TZ, 'wool_yellow');
    if (x % 8 === 0) set(x, 16, TZ, 'lamp');
  }
  // Open doorway into Line 9 N서울타워역 platform (X=-4, Z=-74..-73, Y=14..16)
  fill(-5, 14, -75, -3, 16, -72, null);

  // 2. Wide staircase climbing East from Y=13 (X=89) up to Y=21 (X=97)
  for (let s = 0; s < 8; s++) {
    const sx = 90 + s;
    const sy = 14 + s; // 14..21
    fill(sx, sy - 1, TZ - 2, sx, sy + 4, TZ + 2, 'stone');
    fill(sx, sy + 1, TZ - 1, sx, sy + 3, TZ + 1, null);
    for (let z = TZ - 1; z <= TZ + 1; z++) {
      set(sx, sy, z, 'stairs_stone', 1);
    }
  }
  // 3. Upper landing at Y=21 (X=98..101, Z=-79..-72) linking right into 1역 초원중앙역 B2 platform!
  fill(98, 21, -78, 102, 25, -71, 'stone');
  fill(98, 22, -77, 101, 24, -72, null);
  fill(98, 21, -77, 101, 21, -72, 'wool_white');
  set(100, 24, -74, 'lamp');

  addSign(100, 23, -76, '🚇 9호선 환승 통로 (▼ 계단)\n광화문·N서울타워·중앙광장·롯데타워·행복센터·월드컵경기장', 2);
  addSign(-3, 15, -73, '🚇 2호선 환승 통로 (▶ 동쪽)\n1역 초원중앙역 · 2역 설원파크역', 3);

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');
  return count;
}

// Automated 6-car Seoul Metro Line 9 Circular Express Controller
const L9_TRAIN_ID = 'subway-line9-1';
const L9_CARS = 6;
const YAW_FOR_DIR = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];

function buildLine9Loop() {
  const tiles = [];
  // 1) North leg East (+X, dir=1) along Z = -80, X = -150..-1
  for (let x = L9_MIN_X; x < L9_MAX_X; x++) tiles.push({ x, y: L9_TRACK_Y, z: L9_MIN_Z, dir: 1 });
  // 2) East leg South (+Z, dir=2) along X = 0, Z = -80..154
  for (let z = L9_MIN_Z; z < L9_MAX_Z; z++) tiles.push({ x: L9_MAX_X, y: L9_TRACK_Y, z, dir: 2 });
  // 3) South leg West (-X, dir=3) along Z = 155, X = 0..-149
  for (let x = L9_MAX_X; x > L9_MIN_X; x--) tiles.push({ x, y: L9_TRACK_Y, z: L9_MAX_Z, dir: 3 });
  // 4) West leg North (-Z, dir=0) along X = -150, Z = 155..-79
  for (let z = L9_MAX_Z; z > L9_MIN_Z; z--) tiles.push({ x: L9_MIN_X, y: L9_TRACK_Y, z, dir: 0 });
  return tiles;
}

export class SubwayLine9Controller {
  constructor(store, trainManager, broadcastFn) {
    this.store = store;
    this.trainManager = trainManager;
    this.broadcast = broadcastFn;
    this.loop = buildLine9Loop();
    this.loopLen = this.loop.length; // 770 tiles

    // Find station stop indices along the clockwise loop
    const stops = L9_STATIONS.map((st) => ({
      st,
      idx: this.loop.findIndex(t => t.x === st.cx && t.z === st.cz)
    })).filter(s => s.idx >= 0).sort((a, b) => a.idx - b.idx);

    // Build smooth 180-second circular schedule stopping 12s at each of the 6 stations
    this.schedule = [];
    let tCursor = 0;
    const speedTilesPerSec = 10.5;
    for (let i = 0; i < stops.length; i++) {
      const cur = stops[i];
      const next = stops[(i + 1) % stops.length];
      const travelTiles = i < stops.length - 1 ? (next.idx - cur.idx) : (this.loopLen - cur.idx + stops[0].idx);
      const travelSec = Math.max(6, travelTiles / speedTilesPerSec);
      this.schedule.push({ t: tCursor, d: cur.idx, stId: cur.st.id, phase: `9호선 ${cur.st.name} 승하차 중` });
      tCursor += 12;
      this.schedule.push({ t: tCursor, d: cur.idx, stId: null, phase: `9호선 ${cur.st.name} → ${next.st.name} 운행 중` });
      tCursor += travelSec;
    }
    this.cycleSec = tCursor;
    this.schedule.push({ t: this.cycleSec, d: stops[0].idx + this.loopLen, stId: stops[0].st.id, phase: `9호선 ${stops[0].st.name} 도착` });

    this.activeStId = null;
    this.startEpoch = Date.now();
    this._ensureTrain();
  }

  _ensureTrain() {
    let t = this.trainManager.trains.get(L9_TRAIN_ID);
    const startTile = this.loop[0];
    if (!t) {
      t = {
        id: L9_TRAIN_ID,
        owner: '서울메트로 9호선',
        systemSubway: true,
        lineId: 'line9',
        lineColor: '#BDB092',
        cars: L9_CARS,
        moving: false,
        speed: 10.5,
        dir: startTile.dir,
        progress: 0,
        path: [startTile],
        riderId: null,
        riderName: null,
        phaseText: '9호선 순환 급행 운행 중'
      };
      this.trainManager.trains.set(L9_TRAIN_ID, t);
    } else {
      t.systemSubway = true;
      t.lineId = 'line9';
      t.lineColor = '#BDB092';
      t.cars = L9_CARS;
    }
  }

  _setPsd(stId) {
    if (this.activeStId === stId) return;
    const changes = [];
    const apply = (id, open) => {
      const st = L9_STATIONS.find(s => s.id === id);
      if (!st) return;
      const blk = open ? 'psd_open' : 'psd_closed';
      if (st.axis === 'x') {
        const dirZ = st.cz === L9_MIN_Z ? 1 : -1;
        const pz = st.cz + dirZ * 2;
        const fDir = dirZ > 0 ? 0 : 2;
        for (let x = st.cx - 4; x <= st.cx + 4; x += 2) {
          for (const dy of [1, 2]) {
            this.store.setBlock(x, L9_PLAT_Y + dy, pz, blk, 'SubwayL9');
            this.store.setFacing(x, L9_PLAT_Y + dy, pz, fDir);
            changes.push({ x, y: L9_PLAT_Y + dy, z: pz, block: blk, facing: fDir });
          }
        }
      } else {
        const px = st.cx + 2;
        for (let z = st.cz - 4; z <= st.cz + 4; z += 2) {
          for (const dy of [1, 2]) {
            this.store.setBlock(px, L9_PLAT_Y + dy, z, blk, 'SubwayL9');
            this.store.setFacing(px, L9_PLAT_Y + dy, z, 3);
            changes.push({ x: px, y: L9_PLAT_Y + dy, z, block: blk, facing: 3 });
          }
        }
      }
    };
    if (this.activeStId) apply(this.activeStId, false);
    if (stId) apply(stId, true);
    this.activeStId = stId;
    if (changes.length > 0) this.broadcast({ type: 'blocks_batch', changes, by: 'SubwayL9' }, null, 'sandbox');
  }

  _sample(dist) {
    const wrapped = ((dist % this.loopLen) + this.loopLen) % this.loopLen;
    const i0 = Math.floor(wrapped);
    const frac = wrapped - i0;
    const i1 = (i0 + 1) % this.loopLen;
    const a = this.loop[i0], b = this.loop[i1];
    return {
      x: a.x + (b.x - a.x) * frac + 0.5,
      y: a.y + 0.14,
      z: a.z + (b.z - a.z) * frac + 0.5,
      yaw: YAW_FOR_DIR[a.dir] ?? 0,
      tile: a
    };
  }

  tick() {
    const elapsed = ((Date.now() - this.startEpoch) / 1000) % this.cycleSec;
    let seg = 0;
    for (let i = 0; i < this.schedule.length - 1; i++) {
      if (elapsed >= this.schedule[i].t && elapsed < this.schedule[i + 1].t) { seg = i; break; }
    }
    const a = this.schedule[seg], b = this.schedule[seg + 1];
    const span = Math.max(0.001, b.t - a.t);
    const u = Math.max(0, Math.min(1, (elapsed - a.t) / span));
    const isMoving = Math.abs(b.d - a.d) > 0.01;
    const curDist = isMoving ? (a.d + (b.d - a.d) * u) : a.d;

    this._setPsd(isMoving ? null : a.stId);
    const t = this.trainManager.trains.get(L9_TRAIN_ID);
    if (t) {
      const units = [];
      for (let c = 0; c < L9_CARS; c++) {
        const s = this._sample(curDist - c * 1.18);
        units.push({ x: s.x, y: s.y, z: s.z, yaw: s.yaw });
      }
      const head = this._sample(curDist);
      t.moving = isMoving;
      t.dir = head.tile.dir;
      t.path = [head.tile];
      t.customUnits = units;
      t.phaseText = a.phase;
    }
    return isMoving;
  }
}

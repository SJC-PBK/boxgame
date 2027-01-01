// Sandbox World Permanent Landmarks:
// 1. Happiness Plus Center Clone (from saved snapshot #13, rotated 180° so 1F Main Entrance faces spawn!) at (-75, 34, 94)
// 2. 5-Story Semi-Basement Family Villa (401호 & 402호 mirror-symmetric, side-by-side front doors & split UP/DOWN stairwell) at (-78, 36, -45)
import { createCenterWorld } from './centerWorld.js';
import { createJobVillageWorld } from './jobWorld.js';
import { BLOCKS } from './blocks.js';

export const SANDBOX_CENTER_ORIGIN = { x: -75, y: 34, z: 94 };
export const SANDBOX_JOB_VILLAGE_ORIGIN = { x: -78, y: 35, z: 58 };
export const SANDBOX_VILLA_ORIGIN = { x: -78, y: 36, z: -45 };
export const SANDBOX_VILLA_BOUNDS = { minX: -80, maxX: -42, minY: 30, maxY: 64, minZ: -66, maxZ: -24 };
export const SANDBOX_CELESVILLE_ORIGIN = { x: 48, y: 36, z: 28 };
export const SANDBOX_CENTER_SNAPSHOT_NUM = 13;

// Load snapshot #13 data if available (falling back to live centerFurn/signOverrides/centerPylon)
export function getCenterSnapshotSource(store, snapshotNum = SANDBOX_CENTER_SNAPSHOT_NUM) {
  const snap = store.loadSnapshot ? store.loadSnapshot(snapshotNum) : null;
  if (snap && snap.entry?.world === 'center' && snap.data) {
    return {
      sourceLabel: `#${snapshotNum} "${snap.entry.name}"`,
      centerFurn: snap.data.centerFurn || {},
      signOverrides: snap.data.signOverrides || {},
      centerPylon: snap.data.centerPylon || store.centerPylon
    };
  }
  return {
    sourceLabel: '현재 행복플러스센터',
    centerFurn: store.centerFurn || {},
    signOverrides: store.signOverrides || {},
    centerPylon: store.centerPylon
  };
}

// Compute rotated (180° around Y) Pylon coordinates for Sandbox clone so it stands right outside the 1F Main Entrance!
export function getSandboxCenterPylon(store) {
  const src = getCenterSnapshotSource(store);
  const p = src.centerPylon || { x: -25.5, y: 5.0, z: 2.2, rotY: 0 };
  return {
    x: SANDBOX_CENTER_ORIGIN.x - (p.x ?? -25.5),
    y: SANDBOX_CENTER_ORIGIN.y + ((p.y ?? 5.0) - 4),
    z: SANDBOX_CENTER_ORIGIN.z - (p.z ?? 2.2),
    rotY: (p.rotY || 0) + Math.PI
  };
}

// Copy Happiness Plus Center (snapshot #13, rotated 180° so 1F Main Entrance faces Sandbox spawn!)
// into the Sandbox World at (-75, 34, 94). Also used by /행플복구!
export function stampCenterIntoSandbox(store, origin = SANDBOX_CENTER_ORIGIN) {
  const cw = createCenterWorld();
  const src = getCenterSnapshotSource(store);

  // Apply snapshot #13 sign overrides
  for (const [k, txt] of Object.entries(src.signOverrides || {})) {
    if (k.startsWith('center:')) {
      const coord = k.slice(7);
      if (cw.signs[coord]) cw.signs[coord].text = txt;
      else {
        const [x, y, z] = coord.split(',').map(Number);
        if (Number.isFinite(x)) cw.signs[coord] = { x, y, z, text: txt, author: 'System' };
      }
    }
  }
  // Apply snapshot #13 custom furniture / block edits!
  for (const f of Object.values(src.centerFurn || {})) {
    if (!f || !cw.inBounds(f.x, f.y, f.z)) continue;
    if (f.block === null) {
      cw.setBlock(f.x, f.y, f.z, null);
      delete cw.facings[`${f.x},${f.y},${f.z}`];
    } else if (BLOCKS[f.block]) {
      cw.setBlock(f.x, f.y, f.z, f.block);
      cw.facings[`${f.x},${f.y},${f.z}`] = Number(f.facing) & 3;
    }
  }

  // Building + entrance canopy + rear 2F parking yard & mechanical parking tower bounds in centerWorld:
  const minCX = -27, maxCX = 38;
  const minCY = 4, maxCY = 48;
  const minCZ = -14, maxCZ = 16;

  // 1. Clear union of both old (unrotated) and new (180°-rotated) footprints so zero stray blocks remain!
  const clearMinX = origin.x - Math.max(Math.abs(minCX), Math.abs(maxCX));
  const clearMaxX = origin.x + Math.max(Math.abs(minCX), Math.abs(maxCX));
  const clearMinZ = origin.z - Math.max(Math.abs(minCZ), Math.abs(maxCZ));
  const clearMaxZ = origin.z + Math.max(Math.abs(minCZ), Math.abs(maxCZ));
  for (let sy = origin.y; sy <= origin.y + (maxCY - 4) + 2; sy++) {
    for (let sx = clearMinX; sx <= clearMaxX; sx++) {
      for (let sz = clearMinZ; sz <= clearMaxZ; sz++) {
        if (store.inBounds(sx, sy, sz) && store.deltas.has(`${sx},${sy},${sz}`)) {
          store.setBlock(sx, sy, sz, null, 'System');
        }
      }
    }
  }

  let placed = 0;
  let signsCount = 0;

  // 2. Solid foundation pad beneath the 180°-rotated building (y = origin.y - 4 .. origin.y - 1)
  for (let cx = minCX; cx <= maxCX; cx++) {
    const sx = origin.x - cx; // 180° rotation!
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      const sz = origin.z - cz; // 180° rotation!
      for (let fy = origin.y - 4; fy < origin.y; fy++) {
        if (store.inBounds(sx, fy, sz)) {
          store.setBlock(sx, fy, sz, 'stone', 'System');
        }
      }
    }
  }

  // 3. Stamp every block + rotated facing (facing + 2) & 3
  for (let cy = minCY; cy <= maxCY; cy++) {
    const sy = origin.y + (cy - 4);
    for (let cx = minCX; cx <= maxCX; cx++) {
      const sx = origin.x - cx; // 180° rotation around Y!
      for (let cz = minCZ; cz <= maxCZ; cz++) {
        const sz = origin.z - cz; // 180° rotation around Y!
        if (!store.inBounds(sx, sy, sz)) continue;
        const bId = cw.getBlock(cx, cy, cz);
        if (bId === 'bedrock') continue;
        store.setBlock(sx, sy, sz, bId || null, 'System');
        const ck = `${cx},${cy},${cz}`;
        if (bId && cw.facings[ck] !== undefined) {
          store.setFacing(sx, sy, sz, (cw.facings[ck] + 2) & 3);
        }
        if (bId) placed++;
      }
    }
  }

  // 4. Copy all signs inside the stamped region (180° rotated)
  for (const s of Object.values(cw.signs)) {
    if (s.x < minCX || s.x > maxCX || s.y < minCY || s.y > maxCY || s.z < minCZ || s.z > maxCZ) continue;
    const sx = origin.x - s.x;
    const sy = origin.y + (s.y - 4);
    const sz = origin.z - s.z;
    if (!store.inBounds(sx, sy, sz)) continue;
    // Only keep sign if a sign block exists there
    const blk = store.getBlock(sx, sy, sz);
    if (blk !== 'sign' && blk !== 'sign_fixed') continue;
    store.signs[`${sx},${sy},${sz}`] = {
      x: sx, y: sy, z: sz,
      text: s.text,
      author: 'System',
      fixed: blk === 'sign_fixed' || !!s.fixed,
      facing: s.facing !== undefined ? ((s.facing + 2) & 3) : 2
    };
    signsCount++;
  }

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');

  return {
    placed,
    signsCount,
    sourceLabel: src.sourceLabel,
    bounds: {
      minX: origin.x - maxCX, maxX: origin.x - minCX,
      minY: origin.y, maxY: origin.y + (maxCY - 4),
      minZ: origin.z - maxCZ, maxZ: origin.z - minCZ
    }
  };
}

// Build the 5-Story Semi-Basement Family Villa (1F 반지하 + 2F~5F, 401호 & 402호 mirror-symmetric)
// - Side-by-side unit front doors (현관문) on West side of stairwell landing (dx=11, dz=17 for x02호 & dz=21 for x01호)
// - Split central stairwell (dz=17..21): looking from East entrance, RIGHT (dz=17..18) = UP stairs, LEFT (dz=20..21) = DOWN stairs!
// - 1F semi-basement floor at y=34 so 1F living room windows (y=36..37) sit flush with the y=36 parking lot ground!
export function stampVillaIntoSandbox(store, origin = SANDBOX_VILLA_ORIGIN) {
  const OX = origin.x;      // -78 (west wall of villa)
  const GROUND = origin.y;  // 36  (parking lot / street ground level)
  const OZ = origin.z - 19; // -64 .. -26 (centered around z = -45, depth 39: dz 0..38)

  const BW = 25;     // dx: 0..24 (building footprint)
  const BD = 39;     // dz: 0..38 (North unit 0..16, Stairwell 17..21, South mirror unit 22..38)
  const PARK_W = 10; // dx: 25..34 (right-side parking lot & villa entrance)
  const FLOOR_H = 5; // 1 slab + 4 clear interior blocks per floor
  const F1_BASE = GROUND - 2; // y = 34 (1F 반지하!)

  const vx = (dx) => OX + dx;
  const vz = (dz) => OZ + dz;

  let placed = 0;
  let signsCount = 0;

  const set = (x, y, z, id, facing = undefined) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id || null, 'System');
    if (id && facing !== undefined) store.setFacing(x, y, z, facing & 3);
    if (id) placed++;
  };

  const fill = (x1, y1, z1, x2, y2, z2, id) => {
    const aX = Math.min(x1, x2), bX = Math.max(x1, x2);
    const aY = Math.min(y1, y2), bY = Math.max(y1, y2);
    const aZ = Math.min(z1, z2), bZ = Math.max(z1, z2);
    for (let y = aY; y <= bY; y++) {
      for (let x = aX; x <= bX; x++) {
        for (let z = aZ; z <= bZ; z++) set(x, y, z, id);
      }
    }
  };

  const setDoor = (x, y, z, id = 'door_closed', facing = 0) => {
    set(x, y, z, id, facing);
    set(x, y + 1, z, id, facing);
  };

  const addFixedSign = (x, y, z, text, facing = 2) => {
    set(x, y, z, 'sign_fixed', facing);
    store.signs[`${x},${y},${z}`] = { x, y, z, text, author: 'System', fixed: true, facing: facing & 3 };
    signsCount++;
  };

  // Clear full villa + parking airspace first
  fill(vx(-2), F1_BASE - 1, vz(-2), vx(BW + PARK_W + 1), F1_BASE + 5 * FLOOR_H + 5, vz(BD + 1), null);

  // Solid foundation under semi-basement & parking lot
  fill(vx(-2), F1_BASE - 4, vz(-2), vx(BW + PARK_W + 1), F1_BASE - 1, vz(BD + 1), 'stone');

  // Right-side Parking Lot & Villa Entrance at y = GROUND (36)
  fill(vx(BW), F1_BASE, vz(-2), vx(BW + PARK_W + 1), GROUND - 1, vz(BD + 1), 'stone');
  fill(vx(BW), GROUND, vz(-2), vx(BW + PARK_W + 1), GROUND, vz(BD + 1), 'cobble');
  for (let dx = BW + 1; dx <= BW + PARK_W; dx++) {
    for (let dz = 0; dz <= BD - 1; dz++) {
      set(vx(dx), GROUND, vz(dz), 'stone');
    }
  }
  for (const pz of [3, 9, 15, 23, 29, 35]) {
    fill(vx(28), GROUND, vz(pz), vx(33), GROUND, vz(pz), 'wool_white');
  }
  fill(vx(BW), GROUND, vz(17), vx(BW + 2), GROUND, vz(21), 'sand');
  for (const [lx, lz] of [[34, 0], [34, 19], [34, 38]]) {
    set(vx(lx), GROUND + 1, vz(lz), 'stone');
    set(vx(lx), GROUND + 2, vz(lz), 'stone');
    set(vx(lx), GROUND + 3, vz(lz), 'lamp');
  }
  addFixedSign(vx(BW + 1), GROUND + 2, vz(36), '🏠 빌라 입구\n주차장 · 101~502호', 1);
  addFixedSign(vx(BW + 1), GROUND + 2, vz(16), '🅿️ 주차장\n(1F 반지하 거실창)', 1);

  const extMat = (x, y, z) => ((x + y * 2 + z) % 7 === 0 ? 'cobble' : 'wool_white');

  // Build one residential unit (North = x02호 when mirror=false; South = x01호 when mirror=true!)
  // Side-by-side front door (현관문) is at dx=11, lz=17 (opening East onto the stairwell landing!)
  // Entryway (현관) is at dx=9..10, lz=16..18 with 신발장 at dx=9, lz=17..18!
  const buildUnit = (fIdx, baseY, mirror) => {
    const floorNum = fIdx + 1;
    const unitLabel = `${floorNum}0${mirror ? '1' : '2'}호`;
    const mapZ = (lz) => vz(mirror ? (BD - 1 - lz) : lz);
    const mapFace = (f) => {
      if (!mirror) return f & 3;
      if (f === 0) return 2;
      if (f === 2) return 0;
      return f & 3;
    };
    const uSet = (dx, dy, lz, id, f = undefined) => set(vx(dx), baseY + dy, mapZ(lz), id, f !== undefined ? mapFace(f) : undefined);
    const uDoor = (dx, dy, lz, id, f) => setDoor(vx(dx), baseY + dy, mapZ(lz), id, mapFace(f));
    const uSign = (dx, dy, lz, text, f) => addFixedSign(vx(dx), baseY + dy, mapZ(lz), text, mapFace(f));

    // Floor: wooden planks in rooms/living, white tile in bathrooms/balconies, sandstone in 현관 (dx 9..11, lz 16..18)
    for (let dx = 1; dx <= BW - 2; dx++) {
      for (let lz = 1; lz <= 15; lz++) {
        let mat = 'planks';
        if ((dx >= 9 && dx <= 12 && lz >= 1 && lz <= 6) || (dx >= 21 && dx <= 23 && lz >= 1 && lz <= 6) || (dx >= 1 && dx <= 2 && lz >= 11 && lz <= 15)) {
          mat = 'wool_white';
        }
        uSet(dx, 0, lz, mat);
      }
    }
    // Entryway vestibule floor (현관: dx 9..11, lz 16..18)
    for (let dx = 9; dx <= 11; dx++) {
      for (let lz = 16; lz <= 18; lz++) uSet(dx, 0, lz, 'sand');
    }

    const wall = (dx1, lz1, dx2, lz2, hMax = 4) => {
      const aX = Math.min(dx1, dx2), bX = Math.max(dx1, dx2);
      const aZ = Math.min(lz1, lz2), bZ = Math.max(lz1, lz2);
      for (let dy = 1; dy <= hMax; dy++) {
        for (let dx = aX; dx <= bX; dx++) {
          for (let lz = aZ; lz <= bZ; lz++) uSet(dx, dy, lz, 'wool_white');
        }
      }
    };

    // 1. 작은방/서재 (dx 1..7, lz 1..5)
    wall(1, 5, 8, 5);
    wall(8, 1, 8, 5);
    uDoor(7, 1, 5, 'door_closed', 2);
    // 2. 화장실 1 & 화장실 2 (dx 9..12, lz 1..6)
    wall(9, 3, 12, 3);
    wall(9, 6, 12, 6);
    wall(12, 1, 12, 6);
    uDoor(12, 1, 2, 'door_closed', 1);
    uDoor(10, 1, 6, 'door_closed', 2);
    // 3. 안방 (dx 13..20, lz 1..6) & 베란다 (dx 21..23, lz 1..6)
    wall(13, 6, 23, 6);
    wall(20, 1, 20, 6);
    uDoor(14, 1, 6, 'door_closed', 2);
    uDoor(20, 1, 5, 'door_glass_closed', 1);
    // 4. 종현이방 (dx 3..8, lz 11..15) & 세탁실 (dx 1..2, lz 11..15)
    wall(1, 10, 8, 10);
    wall(3, 11, 3, 15);
    wall(8, 11, 8, 18); // separates 종현이방 & 현관 신발장
    uDoor(7, 1, 10, 'door_closed', 0);
    uDoor(3, 1, 11, 'door_glass_closed', 3);

    // 5. 현관 (dx 9..11, lz 16..18) — Front door (현관문) opens EAST onto stairwell landing, side-by-side with neighbor!
    // Wall along dx = 11 separating 현관 from stairwell landing (dx = 12..14)
    wall(11, 16, 11, 18);
    // Clear opening between 현관 (lz=16) and unit hallway/living room (lz=15) at dx=9..10!
    for (let dy = 1; dy <= 3; dy++) {
      uSet(9, dy, 16, null);
      uSet(10, dy, 16, null);
    }
    // Side-by-side Front Door (현관문) at dx = 11, lz = 17 opening EAST (facing 1)!
    uDoor(11, 1, 17, 'door_iron_closed', 1);
    // 신발장 on West wall of 현관 (dx = 9, lz = 17..18)
    uSet(9, 1, 17, 'furn_cabinet');
    uSet(9, 1, 18, 'furn_cabinet');

    // ---- Furniture ----
    // 작은방/서재
    uSet(2, 1, 1, 'furn_cabinet');
    uSet(3, 1, 1, 'furn_cabinet');
    uSet(1, 1, 3, 'planks'); uSet(2, 1, 3, 'planks');
    uSet(1, 2, 3, 'bed'); uSet(2, 2, 3, 'bed');
    uSet(3, 1, 3, 'ladder');
    uSet(4, 1, 4, 'furn_office_desk', 2);
    uSet(4, 1, 3, 'furn_office_chair', 2);
    uSet(6, 1, 1, 'furn_cabinet');

    // 부엌
    uSet(1, 1, 6, 'cobble');
    uSet(1, 1, 7, 'water');
    uSet(1, 1, 8, 'furnace');
    uSet(1, 1, 9, 'cobble');
    uSet(4, 1, 9, 'job_fridge');
    uSet(5, 1, 9, 'job_fridge');
    uSet(7, 1, 7, 'furn_white_table');
    uSet(7, 1, 8, 'furn_white_table');
    uSet(6, 1, 7, 'furn_office_chair', 1);
    uSet(8, 1, 8, 'furn_office_chair', 3);

    // 종현이방 & 세탁실
    uSet(4, 1, 11, 'wool_yellow'); uSet(5, 1, 11, 'wool_blue');
    uSet(4, 2, 11, 'wool_blue'); uSet(5, 2, 11, 'wool_yellow');
    uSet(4, 1, 13, 'bed'); uSet(5, 1, 13, 'bed');
    uSet(5, 1, 15, 'furn_tv_screen', 0);
    uSet(4, 1, 15, 'furn_cabinet');
    uSet(7, 1, 14, 'furn_cabinet');
    uSet(1, 1, 14, 'wool_white'); uSet(1, 2, 14, 'glass');

    // 화장실 1 & 2 (뚜껑 개폐 변기!)
    uSet(9, 1, 1, 'furn_toilet_closed', 1);
    uSet(10, 1, 2, 'water');
    uSet(9, 1, 4, 'furn_toilet_closed', 1);
    uSet(11, 1, 4, 'water');

    // 안방 & 베란다
    uSet(14, 1, 1, 'furn_cabinet'); uSet(15, 1, 1, 'furn_cabinet'); uSet(16, 1, 1, 'furn_cabinet');
    uSet(17, 1, 3, 'bed'); uSet(18, 1, 3, 'bed');
    uSet(17, 1, 4, 'bed'); uSet(18, 1, 4, 'bed');
    uSet(16, 1, 5, 'furn_cabinet');
    uSet(21, 1, 2, 'furn_cabinet');

    // 거실
    uSet(16, 1, 7, 'furn_cafe_table');
    uSet(17, 1, 7, 'furn_cafe_table');
    uSet(16, 1, 14, 'furn_sofa', 0);
    uSet(17, 1, 14, 'furn_sofa', 0);
    uSet(18, 1, 14, 'furn_sofa', 0);
    uSet(14, 1, 14, 'furn_cabinet');
    uSet(22, 1, 14, 'wool_white');
    uSet(22, 2, 14, 'wool_white');
    uSet(22, 3, 14, 'slab_white');
    for (let dx = 14; dx <= 21; dx++) {
      for (let lz = 9; lz <= 12; lz++) uSet(dx, 0, lz, 'planks');
    }

    // Ceiling lamps
    for (const [lx, lz] of [[4, 3], [5, 8], [6, 13], [10, 5], [16, 3], [17, 10], [21, 10], [10, 17]]) {
      uSet(lx, 4, lz, 'lamp');
    }

    // Unit number plaque right beside the side-by-side front door on the landing!
    uSign(12, 2, 18, `🏠 ${unitLabel}`, 1);

    if (floorNum === 4) {
      uSign(17, 2, 13, `🛋️ ${unitLabel} 거실`, 0);
      uSign(15, 2, 5, `🛏️ ${unitLabel} 안방`, 0);
      uSign(6, 2, 11, `🧸 종현이방`, 2);
      uSign(4, 2, 2, `💻 서재/작은방`, 2);
      uSign(4, 2, 7, `🍳 부엌`, 1);
    }
  };

  // Build all 5 floors: fIdx = 0 (1F 반지하) .. 4 (5F)
  for (let fIdx = 0; fIdx < 5; fIdx++) {
    const baseY = F1_BASE + fIdx * FLOOR_H; // 34, 39, 44, 49, 54
    const ceilY = baseY + FLOOR_H;

    // Outer textured white stone-brick shell
    for (let y = baseY; y <= ceilY; y++) {
      for (let dx = 0; dx < BW; dx++) {
        for (let dz = 0; dz < BD; dz++) {
          const onOuter = (dx === 0 || dx === BW - 1 || dz === 0 || dz === BD - 1);
          if (!onOuter) continue;
          const isWinY = (y === baseY + 2 || y === baseY + 3);
          const isEastWin = (dx === BW - 1 && isWinY && (
            (dz >= 8 && dz <= 14) || (dz >= 24 && dz <= 30) ||
            (dz >= 2 && dz <= 5) || (dz >= 33 && dz <= 36)
          ));
          const isWestWin = (dx === 0 && isWinY && (
            (dz >= 2 && dz <= 4) || (dz >= 12 && dz <= 14) ||
            (dz >= 24 && dz <= 26) || (dz >= 34 && dz <= 36)
          ));
          const isStairWin = (dx === BW - 1 && fIdx >= 1 && isWinY && dz >= 18 && dz <= 20);
          if (isEastWin || isWestWin || isStairWin) {
            set(vx(dx), y, vz(dz), 'glass');
          } else {
            set(vx(dx), y, vz(dz), extMat(vx(dx), y, vz(dz)));
          }
        }
      }
    }

    // Stairwell outer walls along dz=16 (North) & dz=22 (South), leaving dx=9..10 open for 현관 entry!
    for (let y = baseY + 1; y < ceilY; y++) {
      for (let dx = 1; dx < BW - 1; dx++) {
        set(vx(dx), y, vz(16), 'wool_white');
        set(vx(dx), y, vz(22), 'wool_white');
      }
      // Solid center dividing wall between the two units & entryways (dz=19, dx=1..11)
      for (let dx = 1; dx <= 11; dx++) {
        set(vx(dx), y, vz(19), 'wool_white');
      }
    }

    // Build North unit (x02호) & South mirror unit (x01호)
    buildUnit(fIdx, baseY, false);
    buildUnit(fIdx, baseY, true);

    // West Front-Door Landing (dx = 12..14, dz = 17..21) right in front of the side-by-side x02호 & x01호 doors!
    fill(vx(12), baseY, vz(17), vx(14), baseY, vz(21), 'cobble');
    set(vx(13), baseY + 4, vz(19), 'lamp');
    set(vx(22), baseY + 4, vz(19), 'lamp');
  }

  // ---- Split Central Stairwell (dx = 15..23, dz = 17..21) ----
  // Looking West (-X) from the East Villa Entrance (dx=24):
  //   RIGHT lane (dz = 17..18): 올라가는 계단 (climbs West -X to the next floor's front-door landing!)
  //   CENTER divider (dz = 19, dx = 15..20): separates UP & DOWN flights
  //   LEFT  lane (dz = 20..21): 내려가는 계단 (goes DOWN West -X to 1F 반지하, or climbs East +X from a floor landing to the East mid-landing!)

  // 1. Villa Main Entrance at East wall (y = GROUND = 36, dx = 24, dz = 17..21)
  for (let y = GROUND + 1; y <= GROUND + 3; y++) {
    for (let dz = 18; dz <= 20; dz++) set(vx(BW - 1), y, vz(dz), null);
  }
  setDoor(vx(BW - 1), GROUND + 1, vz(19), 'door_glass_closed', 1);
  // Entrance landing (dx = 21..23, dz = 17..21 at y = GROUND = 36)
  fill(vx(21), GROUND, vz(17), vx(23), GROUND, vz(21), 'cobble');

  // From Entrance (y=36) LEFT lane (dz=20..21) -> DOWN 2 steps West to 1F 반지하 landing (y=34)
  for (const dz of [20, 21]) {
    set(vx(20), GROUND - 1, vz(dz), 'stairs_stone', 1); // y=35
    set(vx(19), GROUND - 2, vz(dz), 'cobble');          // y=34
    fill(vx(15), F1_BASE, vz(dz), vx(18), F1_BASE, vz(dz), 'cobble');
  }
  // From Entrance (y=36) RIGHT lane (dz=17..18) -> UP 3 steps West to 2F landing (y=39)
  for (const dz of [17, 18]) {
    set(vx(20), GROUND + 1, vz(dz), 'stairs_stone', 3); // y=37
    set(vx(19), GROUND + 2, vz(dz), 'stairs_stone', 3); // y=38
    set(vx(18), GROUND + 3, vz(dz), 'stairs_stone', 3); // y=39
    fill(vx(15), GROUND + 3, vz(dz), vx(17), GROUND + 3, vz(dz), 'cobble');
  }

  // 2. Upper split flights: 2F->3F (fIdx=1), 3F->4F (fIdx=2), 4F->5F (fIdx=3)
  for (let fIdx = 1; fIdx <= 3; fIdx++) {
    const baseY = F1_BASE + fIdx * FLOOR_H; // 39, 44, 49
    const midY = baseY + 2;                 // 41, 46, 51
    const nextY = baseY + FLOOR_H;          // 44, 49, 54

    // East mid-landing connecting Left & Right lanes (dx = 21..23, dz = 17..21 at midY)
    fill(vx(21), midY, vz(17), vx(23), midY, vz(21), 'cobble');

    // LEFT lane (dz = 20..21): connects West landing (baseY) <-> East mid-landing (midY)
    // (Climbs East +X following the bottom green arrow; goes DOWN West when viewed from East!)
    for (const dz of [20, 21]) {
      set(vx(15), baseY, vz(dz), 'cobble');
      set(vx(16), baseY + 1, vz(dz), 'stairs_stone', 1);
      set(vx(17), baseY + 2, vz(dz), 'stairs_stone', 1);
      fill(vx(18), midY, vz(dz), vx(20), midY, vz(dz), 'cobble');
    }

    // RIGHT lane (dz = 17..18): connects East mid-landing (midY) -> Next Floor West landing (nextY)
    // (Climbs West -X following the top green arrow — RIGHT side is UP when viewed from East!)
    for (const dz of [17, 18]) {
      set(vx(20), midY + 1, vz(dz), 'stairs_stone', 3);
      set(vx(19), midY + 2, vz(dz), 'stairs_stone', 3);
      set(vx(18), midY + 3, vz(dz), 'stairs_stone', 3);
      fill(vx(15), nextY, vz(dz), vx(17), nextY, vz(dz), 'cobble');
    }

    // Center dividing wall/railing along dz=19, dx=15..20 between the two flights
    for (let dx = 15; dx <= 20; dx++) {
      set(vx(dx), midY, vz(19), 'stone');
      set(vx(dx), midY + 1, vz(19), 'glass');
    }
  }
  // Center divider at ground entrance level
  for (let dx = 15; dx <= 20; dx++) {
    set(vx(dx), GROUND, vz(19), 'stone');
    set(vx(dx), GROUND + 1, vz(19), 'glass');
  }

  // Roof Slab + Dark Sloped Mansard Roof Cap
  const ROOF_Y = F1_BASE + 5 * FLOOR_H; // y = 59
  fill(vx(0), ROOF_Y, vz(0), vx(BW - 1), ROOF_Y, vz(BD - 1), 'stone');
  for (let dx = 0; dx < BW; dx++) {
    for (let dz = 0; dz < BD; dz++) {
      if (dx === 0 || dx === BW - 1 || dz === 0 || dz === BD - 1) {
        set(vx(dx), ROOF_Y + 1, vz(dz), 'coal_ore');
      } else if (dx === 1 || dx === BW - 2 || dz === 1 || dz === BD - 2) {
        set(vx(dx), ROOF_Y + 2, vz(dz), 'coal_ore');
      }
    }
  }
  fill(vx(2), ROOF_Y + 2, vz(2), vx(BW - 3), ROOF_Y + 2, vz(BD - 3), 'cobble');

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');

  return {
    placed,
    signsCount,
    bounds: {
      minX: vx(0), maxX: vx(BW + PARK_W),
      minY: F1_BASE, maxY: ROOF_Y + 2,
      minZ: vz(0), maxZ: vz(BD - 1)
    }
  };
}

// Propagate the live customized 402호 layout (blocks, facings, signs) across ALL 5 floors:
// - 102호, 202호, 302호, 402호, 502호: exact copy of 402호
// - 101호, 201호, 301호, 401호, 501호: exact Z-mirror of 402호 (with N/S facing flip 0 <-> 2)
// Also guarantees every dy=0 floor block is solid (never slab_white / air) so players never fall through!
export function propagateVillaFrom402(store, origin = SANDBOX_VILLA_ORIGIN) {
  const OX = origin.x;      // -78
  const GROUND = origin.y;  // 36
  const OZ = origin.z - 19; // -64
  const BD = 39;            // dz: 0..38
  const FLOOR_H = 5;
  const F1_BASE = GROUND - 2; // 34
  const BASE_402 = F1_BASE + 3 * FLOOR_H; // 49 (4F)

  const vx = (dx) => OX + dx;
  const vz = (dz) => OZ + dz;

  // 1. Capture live 402호 template:
  //    Main rooms: dx = 1..23, lz = 1..15 (dy = 0..4)
  //    Entryway & corridor wall: dx = 1..11, lz = 16..18 (dy = 0..4)
  //    Stairwell-side wall: dx = 12..23, lz = 16 (dy = 0..4)
  const inUnitTemplate = (dx, lz) => (
    (dx >= 1 && dx <= 23 && lz >= 1 && lz <= 16) ||
    (dx >= 1 && dx <= 11 && lz >= 17 && lz <= 18)
  );

  const template = [];
  for (let dy = 0; dy <= 4; dy++) {
    for (let dx = 1; dx <= 23; dx++) {
      for (let lz = 1; lz <= 18; lz++) {
        if (!inUnitTemplate(dx, lz)) continue;
        const sx = vx(dx), sy = BASE_402 + dy, sz = vz(lz);
        const k = `${sx},${sy},${sz}`;
        let blk = store.getBlock(sx, sy, sz);
        // Never allow non-solid slab_white or air holes on the floor slab (dy=0)!
        if (dy === 0 && (!blk || blk === 'slab_white')) blk = 'planks';
        const facing = store.facings[k];
        const sign = store.signs[k] ? { ...store.signs[k] } : null;
        template.push({ dx, dy, lz, blk, facing, sign });
      }
    }
  }

  let updated = 0;
  for (let fIdx = 0; fIdx < 5; fIdx++) {
    const baseY = F1_BASE + fIdx * FLOOR_H;
    const floorNum = fIdx + 1;

    for (const mirror of [false, true]) {
      const unitLabel = `${floorNum}0${mirror ? '1' : '2'}호`;
      const mapZ = (lz) => vz(mirror ? (BD - 1 - lz) : lz);
      const mapFace = (f) => {
        if (f === undefined) return undefined;
        if (!mirror) return f & 3;
        if (f === 0) return 2;
        if (f === 2) return 0;
        return f & 3;
      };

      for (const cell of template) {
        const tx = vx(cell.dx);
        const ty = baseY + cell.dy;
        const tz = mapZ(cell.lz);
        if (!store.inBounds(tx, ty, tz)) continue;
        const tk = `${tx},${ty},${tz}`;
        store.setBlock(tx, ty, tz, cell.blk || null, 'System');
        if (cell.blk && cell.facing !== undefined) {
          store.setFacing(tx, ty, tz, mapFace(cell.facing));
        }
        if (cell.sign && (cell.blk === 'sign' || cell.blk === 'sign_fixed')) {
          const text = String(cell.sign.text || '').replace(/402호/g, unitLabel);
          store.signs[tk] = {
            x: tx, y: ty, z: tz,
            text,
            author: cell.sign.author || 'System',
            fixed: cell.blk === 'sign_fixed' || !!cell.sign.fixed,
            facing: mapFace(cell.sign.facing ?? cell.facing ?? 2)
          };
        }
        updated++;
      }

      // Refresh each unit's own front door plaque on the stairwell landing (dx=12, lz=18)
      const px = vx(12), py = baseY + 2, pz = mapZ(18);
      if (store.inBounds(px, py, pz)) {
        store.setBlock(px, py, pz, 'sign_fixed', 'System');
        store.setFacing(px, py, pz, 1);
        store.signs[`${px},${py},${pz}`] = { x: px, y: py, z: pz, text: `🏠 ${unitLabel}`, author: 'System', fixed: true, facing: 1 };
      }
    }
  }

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');
  return { updated };
}

// Build a sample circular train loop right near central spawn (x: -12..8, z: 10..20, y = 37)
// Showcases: straight, curve, cross, switchable branch, yellow whistle card, red stop card & a 3-car train!
export function stampSampleTrainLoop(store, trains) {
  const Y = 37; // rail surface level (solid bed at Y-1 = 36)
  const setRail = (x, z, id, facing = 0) => {
    // Ensure flat solid rail bed underneath & clear 3 blocks of air above
    for (let fy = Y - 3; fy <= Y - 2; fy++) store.setBlock(x, fy, z, 'dirt', 'System');
    store.setBlock(x, Y - 1, z, 'cobble', 'System');
    for (let cy = Y + 1; cy <= Y + 3; cy++) store.setBlock(x, cy, z, null, 'System');
    store.setBlock(x, Y, z, id, 'System');
    store.setFacing(x, Y, z, facing & 3);
  };

  // Clear inside platform edge around station sign
  for (let x = -13; x <= 9; x++) {
    for (let z = 9; z <= 21; z++) {
      if (store.getBlock(x, Y - 1, z) === null || store.getBlock(x, Y - 1, z) === 'water') {
        store.setBlock(x, Y - 1, z, 'grass', 'System');
      }
    }
  }

  // 4 Curve Corners: 0=N<->E, 1=E<->S, 2=S<->W, 3=W<->N
  setRail(-12, 10, 'rail_curve', 1); // NW corner: E <-> S
  setRail(8, 10, 'rail_curve', 2);   // NE corner: S <-> W
  setRail(8, 20, 'rail_curve', 3);   // SE corner: W <-> N
  setRail(-12, 20, 'rail_curve', 0); // SW corner: N <-> E

  // North & South Straightaways (East-West, facing 1)
  for (let x = -11; x <= 7; x++) {
    setRail(x, 10, 'rail_straight', 1);
    setRail(x, 20, 'rail_straight', 1);
  }
  // West & East Straightaways (North-South, facing 0)
  for (let z = 11; z <= 19; z++) {
    setRail(-12, z, 'rail_straight', 0);
    setRail(8, z, 'rail_straight', 0);
  }

  // Yellow Whistle Card on North straightaway right in front of spawn!
  setRail(2, 10, 'rail_card_yellow', 1);

  // Switchable Branch Junction at (-2, 10) -> inner siding x = -2, z = 11..19 -> rejoins at (-2, 20)
  setRail(-2, 10, 'rail_branch', 1); // rear=W, straight=E, branch=S!
  for (let z = 11; z <= 19; z++) {
    setRail(-2, z, 'rail_straight', 0);
  }
  setRail(-2, 20, 'rail_branch', 3); // rear=E, straight=W, branch=N!
  // Red Stop Card on the inner siding (switch branch to green to divert and stop here!)
  setRail(-2, 13, 'rail_card_red', 0);
  // Crossing rail at (-2, 15) with short decorative cross-track
  setRail(-2, 15, 'rail_cross', 0);
  setRail(-4, 15, 'rail_straight', 1);
  setRail(-3, 15, 'rail_straight', 1);
  setRail(-1, 15, 'rail_straight', 1);
  setRail(0, 15, 'rail_straight', 1);

  // Station platform & fixed instruction sign right beside the North track!
  store.setBlock(-4, Y - 1, 9, 'planks', 'System');
  store.setBlock(-4, Y, 9, 'sign_fixed', 'System');
  store.setFacing(-4, Y, 9, 0);
  store.signs[`-4,${Y},9`] = {
    x: -4, y: Y, z: 9,
    text: '🚂 중앙 순환 기차역\n선두 우클릭: 출발/정지\n분기레일 우클릭: 전환',
    author: 'System', fixed: true, facing: 0
  };
  // Cozy station lamp
  store.setBlock(4, Y - 1, 9, 'stone', 'System');
  store.setBlock(4, Y, 9, 'stone', 'System');
  store.setBlock(4, Y + 1, 9, 'lamp', 'System');

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');

  // Spawn a ready-to-ride 3-car sample train on the North straightaway if none exists nearby
  if (trains && !trains.findTrainNear(-6, Y, 10, 8)) {
    trains.spawnTrain(-6, Y, 10, 1, 3, 'System', false);
  }
}

// 10-Story Mixed-Use Residential & Commercial Building ("우진셀레스빌") at (48, 36, 28):
// - 1F & 2F: Brick/stone commercial shops + residential lobby + stairwell + REAL 1F<->3F moving elevator!
// - 3F: Exact mirror-symmetric 301호 (North) & 302호 (South) 3BR + 2BA + Living + L-Kitchen + 3 Balconies!
// - 4F..10F: Exterior white + vertical gold/wood facade & floor slabs with completely EMPTY open interiors!
export function stampCelesvilleIntoSandbox(store, origin = SANDBOX_CELESVILLE_ORIGIN) {
  const ox = origin.x, oy = origin.y, oz = origin.z;
  const W = 24;      // dx: 0..24 (25 blocks wide)
  const D = 33;      // dz: 0..33 (34 blocks deep — mirror-symmetric North 0..14 + Core 14..19 + South 19..33!)
  const FLOORS = 10; // 1F..2F commercial + 3F furnished mirror units + 4F..10F empty floors
  const FH = 5;      // 5 blocks per floor -> y = 36..86
  let placed = 0;

  const setB = (dx, dy, dz, id, facing) => {
    const x = ox + dx, y = oy + dy, z = oz + dz;
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'System');
    if (id && facing !== undefined) store.setFacing(x, y, z, facing & 3);
    if (id) placed++;
  };
  const fill = (x0, y0, z0, x1, y1, z1, id, facing) => {
    const xa = Math.min(x0, x1), xb = Math.max(x0, x1);
    const ya = Math.min(y0, y1), yb = Math.max(y0, y1);
    const za = Math.min(z0, z1), zb = Math.max(z0, z1);
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        for (let z = za; z <= zb; z++) setB(x, y, z, id, facing);
      }
    }
  };
  const door = (dx, dy, dz, id, facing) => {
    setB(dx, dy, dz, id, facing);
    setB(dx, dy + 1, dz, id, facing);
  };
  const sign = (dx, dy, dz, text, facing = 0) => {
    setB(dx, dy, dz, 'sign_fixed', facing);
    const x = ox + dx, y = oy + dy, z = oz + dz;
    store.signs[`${x},${y},${z}`] = { x, y, z, text, author: 'System', fixed: true, facing: facing & 3 };
  };

  // 1. Clear airspace & lay solid foundation + front sidewalk (dz = -4..-1)
  fill(-1, 0, -5, W + 1, FLOORS * FH + 5, D + 1, null);
  fill(-1, -4, -5, W + 1, -1, D + 1, 'stone');
  fill(-1, -1, -4, W + 1, -1, -1, 'cobble');
  fill(-1, -1, -1, W + 1, -1, -1, 'stone');
  // Two lush street trees in front-left corner (matching photo!)
  for (const tx of [1, 4]) {
    setB(tx, -1, -3, 'dirt');
    fill(tx, 0, -3, tx, 4, -3, 'wood');
    fill(tx - 1, 3, -4, tx + 1, 5, -2, 'leaves');
    setB(tx, 6, -3, 'leaves');
  }

  // Helper: shared central Stairwell (dx=1..7, dz=15..18) + Lobby (dx=8..14, dz=15..18) + Real 1F<->3F Elevator Shaft (dx=16..19, dz=15..18)
  const buildCore = (yBase, floorNum) => {
    // Core boundary walls (North dz=14, South dz=19)
    fill(0, yBase + 1, 14, 20, yBase + 4, 14, 'wool_white');
    fill(0, yBase + 1, 19, 20, yBase + 4, 19, 'wool_white');
    fill(7, yBase + 1, 15, 7, yBase + 4, 18, 'wool_white');  // stairwell east wall
    fill(15, yBase + 1, 15, 15, yBase + 4, 18, 'stone');     // elevator shaft west wall
    fill(20, yBase + 1, 15, 20, yBase + 4, 18, 'stone');     // elevator shaft east wall
    // Lobby floor & ceiling light
    fill(8, yBase, 15, 14, yBase, 18, 'wool_white');
    setB(11, yBase + 4, 16, 'lamp');
    door(7, yBase + 1, 16, 'door_iron_closed', 1); // Stairwell fire door
    sign(13, yBase + 2, 15, `🏢 우진셀레스빌\n${floorNum}층 (${floorNum}F)`, 2);

    // Real 3D Moving Elevator Shaft (dx=16..19, dz=15..18) — open shaft on 1F..3F for smooth cab travel!
    if (floorNum <= 3) {
      fill(16, yBase, 15, 19, yBase + 4, 18, null);
      if (floorNum === 1) fill(16, yBase - 1, 15, 19, yBase - 1, 18, 'stone');
      if (floorNum === 1 || floorNum === 3) {
        // Double iron elevator doors facing West into lobby (dx=15, dz=16..17)
        const doorId = floorNum === 1 ? 'door_iron_open' : 'door_iron_closed';
        door(15, yBase + 1, 16, doorId, 3);
        door(15, yBase + 1, 17, doorId, 3);
        setB(14, yBase + 2, 17, 'btn_metal', 3); // Elevator call button!
        sign(14, yBase + 3, 16, '🛗 엘리베이터\n1F ↔ 3F 전용', 3);
      }
      setB(17, yBase + 4, 16, 'lamp');
    } else {
      // Floors 4..10: sealed shaft above 3F elevator ceiling
      fill(16, yBase, 15, 19, yBase, 18, 'stone');
      fill(16, yBase + 1, 15, 19, yBase + 4, 18, null);
    }

    // Split return stairs in stairwell (dx=1..6, dz=15..18)
    fill(1, yBase, 15, 6, yBase, 18, 'stone');
    if (floorNum < FLOORS) {
      fill(1, yBase + 5, 15, 6, yBase + 5, 18, null);
      fill(3, yBase + 1, 16, 5, yBase + 4, 16, 'stone');
      setB(5, yBase + 1, 17, 'stairs_stone', 3); setB(5, yBase + 1, 18, 'stairs_stone', 3);
      setB(4, yBase + 2, 17, 'stairs_stone', 3); setB(4, yBase + 2, 18, 'stairs_stone', 3);
      setB(3, yBase + 3, 17, 'stairs_stone', 3); setB(3, yBase + 3, 18, 'stairs_stone', 3);
      fill(1, yBase + 3, 15, 2, yBase + 3, 18, 'stone');
      setB(3, yBase + 4, 15, 'stairs_stone', 1);
      setB(4, yBase + 5, 15, 'stairs_stone', 1);
      fill(5, yBase + 5, 15, 6, yBase + 5, 16, 'stone');
    }
    setB(2, yBase + 4, 16, 'lamp');
  };

  // =========================================================================
  // 1F (yBase = 0): Commercial Street Shops + Parking Entrance + Main Lobby
  // =========================================================================
  {
    const y0 = 0;
    fill(0, y0, 0, W, y0, D, 'stone');
    fill(0, y0 + 1, 0, W, y0 + 4, 0, 'stone');
    fill(0, y0 + 1, D, W, y0 + 4, D, 'stone');
    fill(0, y0 + 1, 0, 0, y0 + 4, D, 'brick');
    fill(W, y0 + 1, 0, W, y0 + 4, D, 'brick');
    fill(0, y0 + 4, 0, W, y0 + 4, 0, 'coal_ore');

    // North Front Shops (dz = 1..13)
    fill(1, y0, 1, 7, y0, 13, 'planks');
    fill(7, y0 + 1, 1, 7, y0 + 4, 13, 'wool_white');
    fill(1, y0 + 1, 0, 6, y0 + 3, 0, 'glass');
    door(3, y0 + 1, 0, 'door_glass_closed', 0);
    setB(2, y0 + 1, 4, 'furn_cafe_table'); setB(2, y0 + 1, 5, 'furn_office_chair', 0);
    setB(5, y0 + 1, 4, 'furn_cafe_table'); setB(5, y0 + 1, 5, 'furn_office_chair', 0);
    setB(2, y0 + 1, 9, 'furn_cafe_table'); setB(5, y0 + 1, 9, 'furn_cafe_table');
    setB(4, y0 + 4, 6, 'lamp'); setB(4, y0 + 4, 11, 'lamp');
    sign(2, y0 + 4, -1, '🍢 고양꼬치\n🔥 오사랑곱창', 0);

    // Main Residential Entrance Corridor (dx=8..10, dz=0..14) -> 1F Elevator Lobby!
    fill(8, y0, 1, 10, y0, 14, 'wool_white');
    fill(10, y0 + 1, 1, 10, y0 + 4, 13, 'stone');
    fill(8, y0 + 1, 0, 9, y0 + 3, 0, 'glass');
    door(9, y0 + 1, 0, 'door_glass_closed', 0);
    setB(9, y0 + 4, 5, 'lamp'); setB(9, y0 + 4, 11, 'lamp');
    sign(9, y0 + 4, -1, '🏢 우진셀레스빌\n주출입구 (1F↔3F E/V)', 0);

    // Parking Garage Entrance (dx=11..15, dz=0..13)
    fill(11, y0, 1, 15, y0, 13, 'cobble');
    fill(15, y0 + 1, 1, 15, y0 + 4, 13, 'stone');
    fill(11, y0 + 1, 0, 14, y0 + 3, 0, null);
    fill(11, y0, 0, 14, y0, 0, 'wool_yellow');
    setB(13, y0 + 4, 4, 'lamp'); setB(13, y0 + 4, 10, 'lamp');
    sign(13, y0 + 4, -1, '🅿️ 셀레스빌 주차장\nOUT ◀  ▶ IN', 0);

    // Corner Shop (dx=16..23, dz=1..13): The 조은부동산
    fill(16, y0, 1, 23, y0, 13, 'wool_white');
    fill(16, y0 + 1, 0, 23, y0 + 3, 0, 'glass');
    fill(W, y0 + 1, 1, W, y0 + 3, 12, 'glass');
    door(19, y0 + 1, 0, 'door_glass_closed', 0);
    setB(17, y0 + 1, 5, 'furn_office_desk', 0); setB(17, y0 + 1, 6, 'furn_office_chair', 0);
    setB(21, y0 + 1, 5, 'furn_office_desk', 0); setB(21, y0 + 1, 6, 'furn_office_chair', 0);
    setB(19, y0 + 1, 10, 'furn_sofa', 0); setB(22, y0 + 1, 10, 'furn_potted_plant');
    setB(19, y0 + 4, 4, 'lamp'); setB(21, y0 + 4, 10, 'lamp');
    sign(20, y0 + 4, -1, '🏠 The 조은부동산\n공인중개사사무소', 0);

    // South Half 1F Commercial Space (dz = 20..32): Open Cafe & Convenience Store
    fill(1, y0, 20, 23, y0, 32, 'planks');
    fill(2, y0 + 1, D, 22, y0 + 3, D, 'glass');
    fill(W, y0 + 1, 21, W, y0 + 3, 31, 'glass');
    door(11, y0 + 1, D, 'door_glass_closed', 2);
    setB(6, y0 + 4, 26, 'lamp'); setB(18, y0 + 4, 26, 'lamp');

    buildCore(y0, 1);
    fill(8, y0 + 1, 14, 10, y0 + 3, 14, null); // Open passage from front entrance into 1F lobby
    door(11, y0 + 1, 19, 'door_glass_closed', 2); // South commercial door from lobby
  }

  // =========================================================================
  // 2F (yBase = 5): Commercial 2nd Floor (무결 태권도 · 채움 요가 · 병의원 · 주민대표회의)
  // =========================================================================
  {
    const y0 = FH;
    fill(0, y0, 0, W, y0, D, 'stone');
    fill(0, y0 + 1, 0, W, y0 + 4, 0, 'brick');
    fill(0, y0 + 1, D, W, y0 + 4, D, 'brick');
    fill(0, y0 + 1, 0, 0, y0 + 4, D, 'brick');
    fill(W, y0 + 1, 0, W, y0 + 4, D, 'brick');
    fill(1, y0 + 2, 0, 23, y0 + 3, 0, 'glass');
    fill(1, y0 + 1, 0, 23, y0 + 1, 0, 'wool_blue');
    fill(1, y0 + 2, D, 23, y0 + 3, D, 'glass');
    fill(W, y0 + 2, 1, W, y0 + 3, 32, 'glass');
    fill(0, y0 + 2, 1, 0, y0 + 3, 32, 'glass');

    fill(1, y0, 1, 11, y0, 13, 'planks');
    fill(12, y0 + 1, 1, 12, y0 + 4, 13, 'wool_white');
    setB(5, y0 + 4, 6, 'lamp'); setB(9, y0 + 4, 6, 'lamp');
    sign(6, y0 + 4, -1, '🥋 무결 태권도\n🧘 채움 요가 (2F)', 0);

    fill(13, y0, 1, 23, y0, 13, 'wool_white');
    setB(16, y0 + 1, 5, 'furn_white_table'); setB(17, y0 + 1, 5, 'furn_white_table');
    setB(16, y0 + 1, 6, 'furn_office_chair', 0); setB(17, y0 + 1, 6, 'furn_office_chair', 0);
    setB(21, y0 + 1, 5, 'furn_office_desk', 0); setB(21, y0 + 1, 6, 'furn_office_chair', 0);
    setB(18, y0 + 1, 10, 'furn_tv_screen', 0);
    setB(17, y0 + 4, 6, 'lamp'); setB(21, y0 + 4, 10, 'lamp');
    sign(18, y0 + 4, -1, '🏥 병의원 임대\n🏛️ 주민 대표 회의', 0);

    fill(1, y0, 20, 23, y0, 32, 'wool_white');
    setB(7, y0 + 4, 26, 'lamp'); setB(17, y0 + 4, 26, 'lamp');

    buildCore(y0, 2);
    door(9, y0 + 1, 14, 'door_glass_closed', 0);
    door(13, y0 + 1, 14, 'door_glass_closed', 0);
    door(11, y0 + 1, 19, 'door_glass_closed', 2);
  }

  // Helper: stamp one full 3BR + 2BA + Living + L-Kitchen + 3 Balconies unit on 3F!
  // mirrorZ = false -> North unit (301호, dz 0..14)
  // mirrorZ = true  -> South unit (302호, dz 33..19, exact mirror reflection across center core!)
  const buildMirrorUnit = (y0, mirrorZ, unitLabel) => {
    const mz = (z) => mirrorZ ? (D - z) : z;
    const mf = (f) => {
      if (!mirrorZ || f === undefined) return f;
      const d = f & 3;
      return d === 0 ? 2 : (d === 2 ? 0 : d);
    };
    const uSet = (dx, dy, dz, id, f) => setB(dx, dy, mz(dz), id, mf(f));
    const uFill = (x0, ya, z0, x1, yb, z1, id, f) => fill(x0, ya, mz(z0), x1, yb, mz(z1), id, mf(f));
    const uDoor = (dx, dy, dz, id, f) => door(dx, dy, mz(dz), id, mf(f));

    // Floors
    uFill(1, y0, 5, 20, y0, 13, 'planks');       // Living & Kitchen
    uFill(16, y0, 1, 20, y0, 5, 'sand');         // Master Bedroom (안방)
    uFill(4, y0, 1, 9, y0, 4, 'sand');           // Bedroom 2 (침실2)
    uFill(4, y0, 10, 9, y0, 13, 'sand');         // Bedroom 3 (침실3)
    uFill(10, y0, 1, 12, y0, 4, 'wool_white');   // Main Bathroom
    uFill(13, y0, 1, 15, y0, 3, 'wool_white');   // En-suite Bathroom
    uFill(21, y0, 4, 23, y0, 16, 'wool_white');  // Full-length Right Balcony
    uFill(1, y0, 1, 3, y0, 4, 'wool_white');     // Outer Left Balcony
    uFill(1, y0, 10, 3, y0, 13, 'wool_white');   // Inner Left Utility Balcony
    // Checkered Foyer (현관, dx=10..12, dz=12..13)
    for (let fx = 10; fx <= 12; fx++) {
      for (let fz = 12; fz <= 13; fz++) {
        uSet(fx, y0, fz, (fx + fz) % 2 === 0 ? 'wool_white' : 'stone');
      }
    }

    // Front Entry Door from Lobby into Foyer (dx=11, dz=14) + Unit Sign in Lobby
    uDoor(11, y0 + 1, 14, 'door_iron_closed', 0);
    sign(10, y0 + 2, mz(15), `🏠 ${unitLabel}`, mf(2));

    // Partition Walls & Doors
    uFill(3, y0 + 1, 1, 3, y0 + 4, 4, 'wool_white');
    uFill(3, y0 + 2, 2, 3, y0 + 3, 3, 'glass');
    uDoor(3, y0 + 1, 2, 'door_glass_closed', 1);

    uFill(1, y0 + 1, 5, 9, y0 + 4, 5, 'wool_white');
    uFill(9, y0 + 1, 1, 9, y0 + 4, 5, 'wool_white');
    uDoor(8, y0 + 1, 5, 'door_closed', 2);

    uFill(12, y0 + 1, 1, 12, y0 + 4, 5, 'wool_white');
    uFill(10, y0 + 1, 5, 12, y0 + 4, 5, 'wool_white');
    uDoor(10, y0 + 1, 5, 'door_closed', 2);

    uFill(15, y0 + 1, 1, 15, y0 + 4, 5, 'wool_white');
    uFill(13, y0 + 1, 3, 15, y0 + 4, 3, 'wool_white');
    uFill(13, y0 + 1, 5, 15, y0 + 4, 5, 'wool_white');
    uDoor(14, y0 + 1, 3, 'door_closed', 2);

    uFill(15, y0 + 1, 6, 20, y0 + 4, 6, 'wool_white');
    uDoor(15, y0 + 1, 5, 'door_closed', 3);

    // Living Room <-> Right Balcony sliding glass wall
    uFill(20, y0 + 1, 4, 20, y0 + 4, 16, 'wool_white');
    uFill(20, y0 + 1, 7, 20, y0 + 3, 12, 'glass');
    uDoor(20, y0 + 1, 9, 'door_glass_closed', 1);

    // Bedroom 3 & Utility Balcony
    uFill(1, y0 + 1, 9, 9, y0 + 4, 9, 'wool_white');
    uFill(9, y0 + 1, 10, 9, y0 + 4, 13, 'wool_white');
    uFill(3, y0 + 1, 10, 3, y0 + 4, 13, 'wool_white');
    uDoor(9, y0 + 1, 11, 'door_closed', 1);
    uDoor(3, y0 + 1, 11, 'door_glass_closed', 1);
    uDoor(2, y0 + 1, 9, 'door_glass_closed', 0);

    // Divider wall between 301호 balcony & 302호 balcony at center (dz=16..17)
    uFill(21, y0 + 1, 16, 23, y0 + 4, 16, 'wool_white');

    // Interior Furniture & Fixtures
    uSet(1, y0 + 1, 6, 'wool_white');
    uSet(2, y0 + 1, 6, 'furnace');
    uSet(3, y0 + 1, 6, 'wool_white');
    uSet(4, y0 + 1, 6, 'chest');
    uSet(1, y0 + 1, 7, 'stone');
    uSet(1, y0 + 1, 8, 'wool_white');
    uSet(5, y0 + 1, 8, 'furn_cafe_table');

    uSet(15, y0 + 1, 12, 'furn_sofa', 0);
    uSet(16, y0 + 1, 12, 'furn_sofa', 0);
    uSet(17, y0 + 1, 12, 'furn_sofa', 0);
    uSet(16, y0 + 1, 10, 'furn_cafe_table');
    uSet(16, y0 + 1, 7, 'furn_tv_screen', 2);
    uSet(19, y0 + 1, 7, 'furn_potted_plant');

    uSet(18, y0 + 1, 2, 'bed'); uSet(19, y0 + 1, 2, 'bed');
    uSet(19, y0 + 1, 5, 'furn_cabinet');
    uSet(10, y0 + 1, 1, 'water'); uSet(11, y0 + 1, 1, 'water');
    uSet(11, y0 + 1, 3, 'furn_toilet_closed', 3);
    uSet(11, y0 + 1, 2, 'stone');
    uSet(13, y0 + 1, 1, 'furn_toilet_closed', 1);
    uSet(13, y0 + 1, 2, 'stone');
    uSet(5, y0 + 1, 2, 'bed');
    uSet(6, y0 + 1, 4, 'furn_office_desk', 2);
    uSet(5, y0 + 1, 12, 'bed');
    uSet(7, y0 + 1, 12, 'furn_office_desk', 2);

    // Ceiling Lamps
    uSet(15, y0 + 4, 9, 'lamp');
    uSet(6, y0 + 4, 7, 'lamp');
    uSet(18, y0 + 4, 3, 'lamp');
    uSet(6, y0 + 4, 2, 'lamp');
    uSet(6, y0 + 4, 11, 'lamp');
    uSet(11, y0 + 4, 3, 'lamp');
    uSet(14, y0 + 4, 2, 'lamp');
    uSet(22, y0 + 4, 10, 'lamp');
  };

  // =========================================================================
  // 3F .. 10F: Exterior White + Gold/Wood Facade (3F Furnished Mirror Units, 4F..10F Open Empty!)
  // =========================================================================
  for (let floorNum = 3; floorNum <= FLOORS; floorNum++) {
    const y0 = (floorNum - 1) * FH;

    fill(0, y0, 0, W, y0, D, 'wool_white');
    fill(0, y0 + 1, 0, W, y0 + 4, 0, 'wool_white');
    fill(0, y0 + 1, D, W, y0 + 4, D, 'wool_white');
    fill(0, y0 + 1, 0, 0, y0 + 4, D, 'wool_white');
    fill(W, y0 + 1, 0, W, y0 + 4, D, 'wool_white');

    // Signature vertical warm gold/yellow & wood-brown accent stripes on white facade!
    for (let dy = 1; dy <= 4; dy++) {
      setB(7, y0 + dy, 0, 'wool_yellow');
      setB(14, y0 + dy, 0, 'planks');
      setB(7, y0 + dy, D, 'wool_yellow');
      setB(14, y0 + dy, D, 'planks');
    }
    // Wide East panoramic balcony glass & North/South/West residential windows
    fill(W, y0 + 1, 4, W, y0 + 1, 29, 'stone');
    fill(W, y0 + 2, 4, W, y0 + 3, 29, 'glass');
    fill(16, y0 + 2, 0, 19, y0 + 3, 0, 'glass');
    fill(5, y0 + 2, 0, 8, y0 + 3, 0, 'glass');
    fill(16, y0 + 2, D, 19, y0 + 3, D, 'glass');
    fill(5, y0 + 2, D, 8, y0 + 3, D, 'glass');
    fill(0, y0 + 2, 1, 0, y0 + 3, 4, 'glass');
    fill(0, y0 + 2, 10, 0, y0 + 3, 13, 'glass');
    fill(0, y0 + 2, 20, 0, y0 + 3, 23, 'glass');
    fill(0, y0 + 2, 29, 0, y0 + 3, 32, 'glass');

    buildCore(y0, floorNum);

    if (floorNum === 3) {
      // ONLY 3F has both mirror-symmetric furnished units (301호 North + 302호 South)!
      buildMirrorUnit(y0, false, '301호');
      buildMirrorUnit(y0, true, '302호');
    } else {
      // 4F..10F: Completely empty open floors (with lobby doorways & basic ceiling lights)
      door(11, y0 + 1, 14, 'door_iron_closed', 0);
      door(11, y0 + 1, 19, 'door_iron_closed', 2);
      setB(12, y0 + 4, 7, 'lamp');
      setB(12, y0 + 4, 26, 'lamp');
    }
  }

  // =========================================================================
  // Rooftop Deck (y = FLOORS * FH = 50 -> world Y = 86)
  // =========================================================================
  const roofY = FLOORS * FH;
  fill(0, roofY, 0, W, roofY, D, 'stone');
  fill(0, roofY + 1, 0, W, roofY + 2, 0, 'wool_white');
  fill(0, roofY + 1, D, W, roofY + 2, D, 'wool_white');
  fill(0, roofY + 1, 0, 0, roofY + 2, D, 'wool_white');
  fill(W, roofY + 1, 0, W, roofY + 2, D, 'wool_white');
  fill(1, roofY + 1, 14, 20, roofY + 3, 19, 'wool_white');
  fill(1, roofY + 4, 14, 20, roofY + 4, 19, 'stone');
  fill(2, roofY + 1, 15, 19, roofY + 3, 18, null);
  door(11, roofY + 1, 14, 'door_iron_closed', 0);
  setB(4, roofY + 2, 4, 'lamp'); setB(20, roofY + 2, 4, 'lamp');
  setB(4, roofY + 2, 29, 'lamp'); setB(20, roofY + 2, 29, 'lamp');
  sign(12, roofY + 2, -1, '🏢 우진셀레스빌\n10층 주상복합 (301·302호)', 0);

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');
  return { placed, origin };
}

// Surgical Update for Woojin Celesville:
// 1. Preserves user's hand-built 1F->3F stairs (X=57..60, Z=29..41, Y=37..45) untouched!
// 2. Removes old elevator shaft (X=63..67, Z=43..46) and moves 1F<->3F elevator to (58, 37, 48) (X=57..59, Z=48..50, doors at Z=47 facing North!)
// 3. Rotates the exact 3F mirror-symmetric 301호 & 302호 floor plan 90° so walking South off the stairs toward the elevator puts:
//    - LEFT  (East, +X: 61..75, Z=33..56) = 301호 (door at 61, 47, 44)
//    - RIGHT (West, -X: 55..41, Z=33..56) = 302호 (door at 55, 47, 44)
//    - FRONT (South, +Z: 57..59, Z=48..50) = New Elevator (1F <-> 3F)
export function applyCelesvilleElevatorAnd3FUpdate(store) {
  let placed = 0;
  const set = (x, y, z, id, facing = undefined) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'CelesvilleUpdate');
    if (facing !== undefined) store.setFacing(x, y, z, facing & 3);
    placed++;
  };
  const fill = (x1, y1, z1, x2, y2, z2, id, facing = undefined) => {
    const minx = Math.min(x1, x2), maxx = Math.max(x1, x2);
    const miny = Math.min(y1, y2), maxy = Math.max(y1, y2);
    const minz = Math.min(z1, z2), maxz = Math.max(z1, z2);
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        for (let z = minz; z <= maxz; z++) {
          set(x, y, z, id, facing);
        }
      }
    }
  };
  const door = (x, y, z, id = 'door_closed', f = 0) => {
    set(x, y, z, id, f);
    set(x, y + 1, z, id, f);
  };
  const sign = (x, y, z, text, f = 0) => {
    set(x, y, z, 'sign_fixed', f);
    store.signs[`${x},${y},${z}`] = { x, y, z, text, author: 'System', fixed: true, facing: f };
  };

  // 1. Remove & seal old elevator shaft (X=63..67, Z=43..46) on 1F (Y=36..40), 2F (Y=41..45), 3F (Y=46..50)
  for (const fy of [36, 41, 46]) {
    fill(63, fy, 43, 67, fy, 46, fy === 36 ? 'stone' : 'wool_white');
    fill(63, fy + 1, 43, 67, fy + 4, 46, null);
    // Cleanly remove old elevator call button at (62, fy+2, 45)
    set(62, fy + 2, 45, null);
    set(62, fy + 3, 44, null);
  }

  // 2. Clear old 3F interior (Y=46..50, X=48..72, Z=28..61) while keeping user's stair arrival opening (X=57..58, Z=40) intact!
  fill(48, 46, 28, 72, 50, 61, null);
  // Restore 3F base slab & 4F floor slab (Y=51) across full rotated 3F footprint (X=40..76, Z=32..57)
  fill(40, 46, 32, 76, 46, 57, 'wool_white');
  fill(40, 51, 32, 76, 51, 57, 'wool_white');
  // Preserve stair arrival opening at (X=57..58, Z=38..41, Y=46) so player steps right off user's top step (Y=45, Z=40) onto 3F hallway (Z=41..42)!
  fill(57, 46, 38, 58, 46, 40, null);
  // Restore clean outer walls around the rotated 3F (X=40..76, Z=32..57, Y=47..50)
  fill(40, 47, 32, 76, 50, 32, 'wool_white'); // North wall
  fill(40, 47, 57, 76, 50, 57, 'wool_white'); // South wall
  fill(40, 47, 32, 40, 50, 57, 'wool_white'); // West outer wall (302호)
  fill(76, 47, 32, 76, 50, 57, 'wool_white'); // East outer wall (301호)
  // Large residential windows on East, West, North, South exterior walls
  fill(40, 48, 35, 40, 49, 54, 'glass');
  fill(76, 48, 35, 76, 49, 54, 'glass');
  fill(43, 48, 57, 53, 49, 57, 'glass');
  fill(63, 48, 57, 73, 49, 57, 'glass');
  fill(43, 48, 32, 53, 49, 32, 'glass');
  fill(63, 48, 32, 73, 49, 32, 'glass');

  // 3. Build 3F Central Hallway (X=56..60, Z=38..47) + Stair safety railings
  fill(56, 46, 41, 60, 46, 47, 'wool_white');
  // Enclosing hallway walls separating East (301호, X=61) and West (302호, X=55)
  fill(55, 47, 33, 55, 50, 56, 'wool_white');
  fill(61, 47, 33, 61, 50, 56, 'wool_white');
  set(58, 50, 44, 'lamp');
  set(58, 50, 46, 'lamp');
  sign(58, 49, 41, '🏢 우진셀레스빌 3층\n◀ 왼쪽: 301호  |  우측: 302호 ▶\n▼ 정면: 엘리베이터', 2);

  // 4. Stamp Exact 90°-Rotated 301호 (East/Left, X=61..75) & 302호 (West/Right, X=55..41)!
  const buildRotatedUnit = (isEast, unitLabel) => {
    // Original unit local coords: uX in 0..23 (width), uZ in 0..14 (depth, 14 = hallway door wall, 0 = outer wall)
    // East (301호): uZ=14 -> X=61, uZ=0 -> X=75; uX=0 -> Z=33, uX=23 -> Z=56
    // West (302호): uZ=14 -> X=55, uZ=0 -> X=41; uX=0 -> Z=33, uX=23 -> Z=56 (exact mirror across X=58!)
    const mx = (uZ) => isEast ? (61 + (14 - uZ)) : (55 - (14 - uZ));
    const mz = (uX) => 33 + uX;
    const rotF = (f) => {
      if (f === undefined) return f;
      const d = f & 3;
      // Original: 0=N(-uZ toward outer), 1=E(+uX), 2=S(+uZ toward hall), 3=W(-uX)
      // East: -uZ -> +X(1), +uX -> +Z(2), +uZ -> -X(3), -uX -> -Z(0)
      // West: -uZ -> -X(3), +uX -> +Z(2), +uZ -> +X(1), -uX -> -Z(0)
      if (isEast) return [1, 2, 3, 0][d];
      return [3, 2, 1, 0][d];
    };
    const y0 = 46;
    const uSet = (uX, dy, uZ, id, f) => set(mx(uZ), y0 + dy, mz(uX), id, rotF(f));
    const uFill = (x0, ya, z0, x1, yb, z1, id, f) => fill(mx(z0), y0 + ya, mz(x0), mx(z1), y0 + yb, mz(x1), id, rotF(f));
    const uDoor = (uX, dy, uZ, id, f) => door(mx(uZ), y0 + dy, mz(uX), id, rotF(f));

    // Floors (exact 1:1 original floor plan!)
    uFill(1, 0, 5, 20, 0, 13, 'planks');       // Living & Kitchen
    uFill(16, 0, 1, 20, 0, 5, 'sand');         // Master Bedroom (안방)
    uFill(4, 0, 1, 9, 0, 4, 'sand');           // Bedroom 2 (침실2)
    uFill(4, 0, 10, 9, 0, 13, 'sand');         // Bedroom 3 (침실3)
    uFill(10, 0, 1, 12, 0, 4, 'wool_white');   // Main Bathroom
    uFill(13, 0, 1, 15, 0, 3, 'wool_white');   // En-suite Bathroom
    uFill(21, 0, 4, 23, 0, 13, 'wool_white');  // Full-length South Balcony
    uFill(1, 0, 1, 3, 0, 4, 'wool_white');     // Outer North Balcony
    uFill(1, 0, 10, 3, 0, 13, 'wool_white');   // Inner Utility Balcony
    // Checkered Foyer (현관)
    for (let fx = 10; fx <= 12; fx++) {
      for (let fz = 12; fz <= 13; fz++) {
        uSet(fx, 0, fz, (fx + fz) % 2 === 0 ? 'wool_white' : 'stone');
      }
    }

    // Front Entry Door from 3F Hallway (uX=11 -> Z=44, uZ=14 -> X=61 or 55) + Unit Sign!
    uDoor(11, 1, 14, 'door_iron_closed', 0);
    sign(isEast ? 60 : 56, y0 + 2, 43, `🏠 ${unitLabel}`, isEast ? 3 : 1);

    // Partition Walls & Doors (1:1 exact original rooms!)
    uFill(3, 1, 1, 3, 4, 4, 'wool_white');
    uFill(3, 2, 2, 3, 3, 3, 'glass');
    uDoor(3, 1, 2, 'door_glass_closed', 1);

    uFill(1, 1, 5, 9, 4, 5, 'wool_white');
    uFill(9, 1, 1, 9, 4, 5, 'wool_white');
    uDoor(8, 1, 5, 'door_closed', 2);

    uFill(12, 1, 1, 12, 4, 5, 'wool_white');
    uFill(10, 1, 5, 12, 4, 5, 'wool_white');
    uDoor(10, 1, 5, 'door_closed', 2);

    uFill(15, 1, 1, 15, 4, 5, 'wool_white');
    uFill(13, 1, 3, 15, 4, 3, 'wool_white');
    uFill(13, 1, 5, 15, 4, 5, 'wool_white');
    uDoor(14, 1, 3, 'door_closed', 2);

    uFill(15, 1, 6, 20, 4, 6, 'wool_white');
    uDoor(15, 1, 5, 'door_closed', 3);

    // Living Room <-> Balcony sliding glass wall
    uFill(20, 1, 4, 20, 4, 13, 'wool_white');
    uFill(20, 1, 7, 20, 3, 12, 'glass');
    uDoor(20, 1, 9, 'door_glass_closed', 1);

    // Bedroom 3 & Utility Balcony
    uFill(1, 1, 9, 9, 4, 9, 'wool_white');
    uFill(9, 1, 10, 9, 4, 13, 'wool_white');
    uFill(3, 1, 10, 3, 4, 13, 'wool_white');
    uDoor(9, 1, 11, 'door_closed', 1);
    uDoor(3, 1, 11, 'door_glass_closed', 1);
    uDoor(2, 1, 9, 'door_glass_closed', 0);

    // Interior Furniture & Fixtures
    uSet(1, 1, 6, 'wool_white');
    uSet(2, 1, 6, 'furnace');
    uSet(3, 1, 6, 'wool_white');
    uSet(4, 1, 6, 'chest');
    uSet(1, 1, 7, 'stone');
    uSet(1, 1, 8, 'wool_white');
    uSet(5, 1, 8, 'furn_cafe_table');

    uSet(15, 1, 12, 'furn_sofa', 0);
    uSet(16, 1, 12, 'furn_sofa', 0);
    uSet(17, 1, 12, 'furn_sofa', 0);
    uSet(16, 1, 10, 'furn_cafe_table');
    uSet(16, 1, 7, 'furn_tv_screen', 2);
    uSet(19, 1, 7, 'furn_potted_plant');

    uSet(18, 1, 2, 'bed'); uSet(19, 1, 2, 'bed');
    uSet(19, 1, 5, 'furn_cabinet');
    uSet(10, 1, 1, 'water'); uSet(11, 1, 1, 'water');
    uSet(11, 1, 3, 'furn_toilet_closed', 3);
    uSet(11, 1, 2, 'stone');
    uSet(13, 1, 1, 'furn_toilet_closed', 1);
    uSet(13, 1, 2, 'stone');
    uSet(5, 1, 2, 'bed');
    uSet(6, 1, 4, 'furn_office_desk', 2);
    uSet(5, 1, 12, 'bed');
    uSet(7, 1, 12, 'furn_office_desk', 2);

    // Ceiling Lamps
    uSet(15, 4, 9, 'lamp');
    uSet(6, 4, 7, 'lamp');
    uSet(18, 4, 3, 'lamp');
    uSet(6, 4, 2, 'lamp');
    uSet(6, 4, 11, 'lamp');
    uSet(11, 4, 3, 'lamp');
    uSet(14, 4, 2, 'lamp');
    uSet(22, 4, 10, 'lamp');
  };

  buildRotatedUnit(true,  '301호'); // Left (East) when facing South toward elevator!
  buildRotatedUnit(false, '302호'); // Right (West) when facing South toward elevator!

  // 5. Build New Real 1F <-> 3F Elevator Shaft at (58, 37, 48) (Interior X=57..59, Z=48..50, Doors at Z=47 facing North!)
  // Enclosing shaft walls from 1F (Y=36) to 3F ceiling (Y=50)
  fill(56, 36, 47, 60, 50, 51, 'stone');
  fill(57, 36, 48, 59, 50, 50, null);      // Clear vertical travel shaft
  fill(57, 35, 48, 59, 35, 50, 'stone');   // Solid pit floor below 1F
  fill(57, 51, 48, 59, 51, 50, 'stone');   // Solid roof cap above 3F
  set(58, 50, 49, 'lamp');                 // Shaft ceiling light
  // 1F (Y=36) & 3F (Y=46) Elevator Doors (X=57..59, Z=47 facing North 0) + Call Buttons!
  for (const [fy, isOpen, flLabel] of [[36, true, '1F'], [46, false, '3F']]) {
    const dId = isOpen ? 'door_iron_open' : 'door_iron_closed';
    for (const dx of [57, 58, 59]) {
      door(dx, fy + 1, 47, dId, 0);
    }
    set(56, fy + 2, 46, 'btn_blue', 0);
    sign(60, fy + 3, 46, `🛗 셀레스빌 엘리베이터 (${flLabel})\n1F ↔ 3F 전용\n버튼·문 우클릭 호출`, 0);
  }

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');
  return placed;
}

// Align Woojin Celesville 4F..10F + Rooftop exterior to match the rotated 3F footprint (X=40..76, Z=32..57)
// STRICTLY preserves 100% of 1F..3F interior (Y=36..50 inside X=48..72 / 3F rooms untouched!)
export function alignCelesvilleExteriorTo3F(store) {
  let placed = 0;
  const set = (x, y, z, id, facing = undefined) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'CelesvilleExterior');
    if (facing !== undefined) store.setFacing(x, y, z, facing & 3);
    placed++;
  };
  const fill = (x1, y1, z1, x2, y2, z2, id, facing = undefined) => {
    const minx = Math.min(x1, x2), maxx = Math.max(x1, x2);
    const miny = Math.min(y1, y2), maxy = Math.max(y1, y2);
    const minz = Math.min(z1, z2), maxz = Math.max(z1, z2);
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        for (let z = minz; z <= maxz; z++) {
          set(x, y, z, id, facing);
        }
      }
    }
  };

  // 1. Clear old misaligned 4F..10F & Rooftop (Y = 51..92 ONLY — NEVER touches 1F..3F Y=36..50!)
  fill(39, 51, 27, 77, 92, 63, null);

  // 2. Rebuild 4F..10F (7 floors, Y = 51..85) matching 3F's exact X=40..76, Z=32..57 footprint!
  const MIN_X = 40, MAX_X = 76, MIN_Z = 32, MAX_Z = 57, FH = 5;
  for (let floorNum = 4; floorNum <= 10; floorNum++) {
    const y0 = 36 + (floorNum - 1) * FH; // 51, 56, 61, 66, 71, 76, 81
    // Floor slab
    fill(MIN_X, y0, MIN_Z, MAX_X, y0, MAX_Z, 'wool_white');
    // Exterior walls
    fill(MIN_X, y0 + 1, MIN_Z, MAX_X, y0 + 4, MIN_Z, 'wool_white');
    fill(MIN_X, y0 + 1, MAX_Z, MAX_X, y0 + 4, MAX_Z, 'wool_white');
    fill(MIN_X, y0 + 1, MIN_Z, MIN_X, y0 + 4, MAX_Z, 'wool_white');
    fill(MAX_X, y0 + 1, MIN_Z, MAX_X, y0 + 4, MAX_Z, 'wool_white');

    // Signature vertical gold/yellow & warm wood accent stripes on North & South facades
    for (let dy = 1; dy <= 4; dy++) {
      for (const sx of [48, 68]) {
        set(sx, y0 + dy, MIN_Z, 'wool_yellow');
        set(sx, y0 + dy, MAX_Z, 'wool_yellow');
      }
      for (const sx of [56, 60]) {
        set(sx, y0 + dy, MIN_Z, 'planks');
        set(sx, y0 + dy, MAX_Z, 'planks');
      }
    }
    // Panoramic residential windows on all 4 facades
    fill(MIN_X, y0 + 2, 35, MIN_X, y0 + 3, 54, 'glass');
    fill(MAX_X, y0 + 2, 35, MAX_X, y0 + 3, 54, 'glass');
    fill(43, y0 + 2, MIN_Z, 46, y0 + 3, MIN_Z, 'glass');
    fill(50, y0 + 2, MIN_Z, 54, y0 + 3, MIN_Z, 'glass');
    fill(62, y0 + 2, MIN_Z, 66, y0 + 3, MIN_Z, 'glass');
    fill(70, y0 + 2, MIN_Z, 73, y0 + 3, MIN_Z, 'glass');
    fill(43, y0 + 2, MAX_Z, 46, y0 + 3, MAX_Z, 'glass');
    fill(50, y0 + 2, MAX_Z, 54, y0 + 3, MAX_Z, 'glass');
    fill(62, y0 + 2, MAX_Z, 66, y0 + 3, MAX_Z, 'glass');
    fill(70, y0 + 2, MAX_Z, 73, y0 + 3, MAX_Z, 'glass');

    // Simple interior ceiling lights (open empty floors 4F..10F)
    set(48, y0 + 4, 44, 'lamp');
    set(58, y0 + 4, 44, 'lamp');
    set(68, y0 + 4, 44, 'lamp');
  }

  // 3. Clean Rooftop Deck (Y = 86) aligned to X=40..76, Z=32..57
  const roofY = 86;
  fill(MIN_X, roofY, MIN_Z, MAX_X, roofY, MAX_Z, 'stone');
  fill(MIN_X, roofY + 1, MIN_Z, MAX_X, roofY + 2, MIN_Z, 'wool_white');
  fill(MIN_X, roofY + 1, MAX_Z, MAX_X, roofY + 2, MAX_Z, 'wool_white');
  fill(MIN_X, roofY + 1, MIN_Z, MIN_X, roofY + 2, MAX_Z, 'wool_white');
  fill(MAX_X, roofY + 1, MIN_Z, MAX_X, roofY + 2, MAX_Z, 'wool_white');
  for (const lx of [46, 58, 70]) {
    set(lx, roofY + 1, 36, 'lamp');
    set(lx, roofY + 1, 53, 'lamp');
  }

  // 4. Clean modern Piloti support columns strictly OUTSIDE 1F..2F (X=40 & X=76, Y=36..45) supporting 3F overhang!
  for (const px of [40, 76]) {
    for (const pz of [32, 40, 48, 57]) {
      fill(px, 35, pz, px, 45, pz, 'stone');
    }
  }

  // 5. Ensure 1F & 3F elevator call buttons at (56, 38, 46) & (56, 48, 46) face North (0) flush on shaft wall Z=47!
  set(56, 38, 46, 'btn_blue', 0);
  set(56, 48, 46, 'btn_blue', 0);

  store.saveNow('world');
  store.saveNow('facings');
  return placed;
}

// Stamp Job Experience Village (Boxworld Cafe + Barista Stations + Plaza + Trees + Signs)
// right beside Happiness Plus Center in Sandbox World at (-78, 35, 58)!
export function stampJobVillageIntoSandbox(store, origin = SANDBOX_JOB_VILLAGE_ORIGIN) {
  const jw = createJobVillageWorld();
  const numToId = {};
  for (const [id, def] of Object.entries(BLOCKS)) numToId[def.numId] = id;

  const minJX = -17, maxJX = 17;
  const minJZ = -16, maxJZ = 16;
  const minJY = 4, maxJY = 16;

  // 1. Solid foundation pad (origin.y - 4 .. origin.y - 1) & clear headroom above
  for (let jx = minJX; jx <= maxJX; jx++) {
    const sx = origin.x + jx;
    for (let jz = minJZ; jz <= maxJZ; jz++) {
      const sz = origin.z + jz;
      for (let fy = origin.y - 4; fy < origin.y; fy++) {
        if (store.inBounds(sx, fy, sz)) store.setBlock(sx, fy, sz, 'stone', 'System');
      }
      for (let cy = origin.y; cy <= origin.y + (maxJY - 4) + 4; cy++) {
        if (store.inBounds(sx, cy, sz)) store.setBlock(sx, cy, sz, null, 'System');
      }
    }
  }

  let placed = 0;
  const SX = jw.bounds.maxX - jw.bounds.minX + 1;
  const SZ = jw.bounds.maxZ - jw.bounds.minZ + 1;
  const getJobBlock = (x, y, z) => {
    const idx = (x - jw.bounds.minX) + SX * ((z - jw.bounds.minZ) + SZ * (y - jw.bounds.minY));
    return numToId[jw.grid[idx]] || null;
  };

  for (let jy = minJY; jy <= maxJY; jy++) {
    const sy = origin.y + (jy - 4);
    for (let jx = minJX; jx <= maxJX; jx++) {
      const sx = origin.x + jx;
      for (let jz = minJZ; jz <= maxJZ; jz++) {
        const sz = origin.z + jz;
        if (!store.inBounds(sx, sy, sz)) continue;
        const bId = getJobBlock(jx, jy, jz);
        if (!bId || bId === 'bedrock') continue;
        store.setBlock(sx, sy, sz, bId, 'System');
        placed++;
      }
    }
  }

  // Copy Job Village signs
  for (const s of Object.values(jw.signs || {})) {
    const sx = origin.x + s.x;
    const sy = origin.y + (s.y - 4);
    const sz = origin.z + s.z;
    if (store.inBounds(sx, sy, sz)) {
      store.signs[`${sx},${sy},${sz}`] = { x: sx, y: sy, z: sz, text: s.text, author: s.author || 'System' };
    }
  }

  // Connecting cobblestone walkway south (Z = origin.z + 15 .. 78) straight to Happiness Plus Center!
  for (let sx = origin.x - 2; sx <= origin.x + 2; sx++) {
    for (let sz = origin.z + 15; sz <= 78; sz++) {
      if (!store.inBounds(sx, origin.y, sz)) continue;
      store.setBlock(sx, origin.y, sz, 'cobble', 'System');
      for (let hy = 1; hy <= 4; hy++) store.setBlock(sx, origin.y + hy, sz, null, 'System');
    }
  }

  store.saveNow('world');
  store.saveNow('signs');
  return { placed };
}

// Sparsely populate natural underwater seabeds (lakes, rivers, ocean) with seaweed & pink/blue coral!
export function stampOceanFloraIntoSandbox(store) {
  let placed = 0;
  let seed = 20270101;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let x = -160; x <= 160; x += 2) {
    for (let z = -160; z <= 160; z += 2) {
      if (rand() > 0.14) continue; // Sparse & natural ("듬성듬성")
      const bx = x + (rand() < 0.5 ? 0 : 1);
      const bz = z + (rand() < 0.5 ? 0 : 1);
      if (!store.inBounds(bx, 33, bz)) continue;
      if (store.getBlock(bx, 33, bz) !== 'water') continue;
      // Find seabed directly below water column
      for (let y = 32; y >= 24; y--) {
        const cur = store.getBlock(bx, y, bz);
        const below = store.getBlock(bx, y - 1, bz);
        if (cur === 'water' && (below === 'sand' || below === 'dirt' || below === 'stone' || below === 'cobble')) {
          const r = rand();
          const flora = r < 0.55 ? 'seaweed' : (r < 0.80 ? 'coral_pink' : 'coral_blue');
          store.setBlock(bx, y, bz, flora, 'OceanFlora');
          placed++;
          break;
        }
      }
    }
  }
  store.saveNow('world');
  return { placed };
}

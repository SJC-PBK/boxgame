// 4 Iconic Seoul Miniature Landmarks built on open untouched land in Sandbox World:
// 1. 🗼 롯데월드타워 (Lotte World Tower) at (0, 36, 155) — Y=36..92 with real 1F <-> 82F Sky Deck Elevator!
// 2. 🏟️ 서울월드컵경기장 (Seoul World Cup Stadium) at (-150, 36, 155)
// 3. 🏯 경복궁 광화문 (Gyeongbokgung Gwanghwamun) at (-140, 36, -80)
// 4. 🗼 N서울타워 (Namsan Seoul Tower) at (0, 36, -110)

export const SEOUL_LANDMARKS = {
  lotte:       { x: 0,    y: 36, z: 155, name: '🗼 롯데월드타워' },
  stadium:     { x: -150, y: 36, z: 155, name: '🏟️ 서울월드컵경기장' },
  gwanghwamun: { x: -140, y: 36, z: -80, name: '🏯 경복궁 광화문' },
  namsan:      { x: 0,    y: 36, z: -110, name: '🗼 N서울타워' }
};

// High-speed 1F <-> Sky Observatory (Y=82) moving elevator inside Lotte World Tower!
export const LOTTE_TOWER_ELEV_CONFIG = {
  id: 'lotte_tower',
  minX: -1,
  maxX: 2,   // X = -1, 0, 1 (3 wide)
  minZ: 154,
  maxZ: 157, // Z = 154, 155, 156 (3 deep)
  doorXs: [-1, 0, 1],
  doorZ: 153,
  doorFacing: 0, // Opens North (-Z) toward main entrance plaza
  buttonX: -2,
  buttonZ: 152,
  floors: [
    { floor: 1, label: '1F 로비',      y: 36 },
    { floor: 2, label: 'SKY 전망대',   y: 80 }
  ]
};

export function stampSeoulLandmarks(store) {
  let placed = 0;
  const set = (x, y, z, id, facing = null) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'SeoulLandmarks');
    if (facing !== null) store.setFacing(x, y, z, facing);
    if (id) placed++;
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

  // =========================================================================
  // 1. 🗼 롯데월드타워 (Lotte World Tower) at (0, 36, 155), Y = 36..92
  // =========================================================================
  {
    const cx = 0, baseY = 36, cz = 155;
    // Solid foundation + grand granite plaza (X=-14..14, Z=138..170)
    fill(cx - 14, baseY - 4, cz - 17, cx + 14, baseY, cz + 15, 'stone');
    fill(cx - 14, baseY + 1, cz - 17, cx + 14, baseY + 56, cz + 15, null);
    for (let x = cx - 13; x <= cx + 13; x++) {
      for (let z = cz - 16; z <= cz + 14; z++) {
        set(x, baseY, z, (x + z) % 2 === 0 ? 'wool_white' : 'stone');
      }
    }
    // Tapering glass skyscraper body (Y = 37..86)
    for (let dy = 1; dy <= 50; dy++) {
      const y = baseY + dy;
      const half = dy <= 12 ? 7 : (dy <= 24 ? 6 : (dy <= 36 ? 5 : (dy <= 45 ? 4 : 3)));
      for (let dx = -half; dx <= half; dx++) {
        for (let dz = -half; dz <= half; dz++) {
          const isWall = Math.abs(dx) === half || Math.abs(dz) === half;
          if (!isWall) continue;
          const isCorner = Math.abs(dx) === half && Math.abs(dz) === half;
          const isBand = dy % 6 === 0;
          set(cx + dx, y, cz + dz, (isCorner || isBand) ? 'wool_white' : 'glass');
        }
      }
    }
    // Twin-prong signature crown spire (Y = 87..92)
    for (let y = baseY + 51; y <= baseY + 55; y++) {
      set(cx - 2, y, cz - 1, 'wool_white');
      set(cx - 2, y, cz,     'glass');
      set(cx - 2, y, cz + 1, 'wool_white');
      set(cx + 2, y, cz - 1, 'wool_white');
      set(cx + 2, y, cz,     'glass');
      set(cx + 2, y, cz + 1, 'wool_white');
    }
    set(cx - 2, baseY + 56, cz, 'lamp');
    set(cx + 2, baseY + 56, cz, 'lamp');

    // 1F Grand Entrance (North -Z side: X=-2..2, Y=37..39, Z=148)
    fill(cx - 2, baseY + 1, cz - 7, cx + 2, baseY + 3, cz - 7, null);
    for (const dx of [-1, 0, 1]) {
      set(cx + dx, baseY + 1, cz - 7, 'door_glass_closed', 0);
      set(cx + dx, baseY + 2, cz - 7, 'door_glass_closed', 0);
    }
    // 1F & Sky Observatory (Y=80) floors + elevator shaft opening (X=-1..1, Z=154..156)
    fill(cx - 4, baseY + 44, cz - 4, cx + 4, baseY + 44, cz + 4, 'wool_white');
    // Clear elevator shaft from Y=37..84 at X=-1..1, Z=154..156
    fill(cx - 1, baseY + 1, cz - 1, cx + 1, baseY + 48, cz + 1, null);
    // Elevator front wall & call buttons at 1F (Y=38) and Sky Deck (Y=82)
    set(cx - 2, baseY + 2, cz - 3, 'btn_blue', 0);
    set(cx - 2, baseY + 46, cz - 3, 'btn_blue', 0);
    // Sky Observatory interior lamps & ceiling
    for (const [lx, lz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      set(cx + lx, baseY + 48, cz + lz, 'lamp');
      set(cx + lx, baseY + 5, cz + lz, 'lamp');
    }
    addSign(cx, baseY + 4, cz - 8, '🗼 롯데월드타워 (SEOUL SKY)\n안쪽 초고속 엘리베이터 → SKY 전망대', 0);
    addSign(cx, baseY + 46, cz - 4, '✨ SEOUL SKY 전망대 (80F)\n서울 랜드마크 파노라마 뷰!', 0);
  }

  // =========================================================================
  // 2. 🏟️ 서울월드컵경기장 (Seoul World Cup Stadium) at (-150, 36, 155)
  // =========================================================================
  {
    const cx = -150, baseY = 36, cz = 155;
    fill(cx - 21, baseY - 4, cz - 17, cx + 21, baseY, cz + 17, 'stone');
    fill(cx - 21, baseY + 1, cz - 17, cx + 21, baseY + 20, cz + 17, null);

    // Green Soccer Pitch (X = cx-12..cx+12, Z = cz-8..cz+8, Y = baseY)
    fill(cx - 12, baseY, cz - 8, cx + 12, baseY, cz + 8, 'grass');
    // White touchlines & halfway line
    for (let x = cx - 12; x <= cx + 12; x++) {
      set(x, baseY, cz - 8, 'wool_white');
      set(x, baseY, cz + 8, 'wool_white');
    }
    for (let z = cz - 8; z <= cz + 8; z++) {
      set(cx - 12, baseY, z, 'wool_white');
      set(cx + 12, baseY, z, 'wool_white');
      set(cx, baseY, z, 'wool_white');
    }
    // Goalposts on West (cx-12) & East (cx+12)
    for (const gx of [cx - 12, cx + 12]) {
      for (let y = baseY + 1; y <= baseY + 3; y++) {
        set(gx, y, cz - 2, 'wool_white');
        set(gx, y, cz + 2, 'wool_white');
      }
      for (let z = cz - 2; z <= cz + 2; z++) set(gx, baseY + 3, z, 'wool_white');
    }

    // Tiered Spectator Stands (4 tiers rising outward)
    for (let tier = 0; tier < 4; tier++) {
      const y = baseY + 1 + tier;
      const rx = 14 + tier;
      const rz = 10 + tier;
      const seatCol = tier % 2 === 0 ? 'wool_red' : 'wool_blue';
      for (let x = cx - rx; x <= cx + rx; x++) {
        if (Math.abs(x - cx) <= 2 && tier < 3) continue; // North/South stadium entrances!
        set(x, y, cz - rz, seatCol);
        set(x, y, cz + rz, seatCol);
      }
      for (let z = cz - rz; z <= cz + rz; z++) {
        set(cx - rx, y, z, seatCol);
        set(cx + rx, y, z, seatCol);
      }
    }

    // Iconic White Stadium Outer Wall & Tensile Roof Canopy (Y = baseY+5..baseY+10)
    for (let y = baseY + 1; y <= baseY + 7; y++) {
      for (let x = cx - 18; x <= cx + 18; x++) {
        if (Math.abs(x - cx) <= 2 && y <= baseY + 4) continue;
        set(x, y, cz - 14, y === baseY + 7 ? 'wool_white' : 'stone');
        set(x, y, cz + 14, y === baseY + 7 ? 'wool_white' : 'stone');
      }
      for (let z = cz - 14; z <= cz + 14; z++) {
        set(cx - 18, y, z, y === baseY + 7 ? 'wool_white' : 'stone');
        set(cx + 18, y, z, y === baseY + 7 ? 'wool_white' : 'stone');
      }
    }
    // Overhanging white canopy ring (over the stands, open sky over the pitch!)
    for (let ring = 0; ring < 4; ring++) {
      const y = baseY + 8 + (ring >= 2 ? 1 : 0);
      const rx = 19 - ring;
      const rz = 15 - ring;
      for (let x = cx - rx; x <= cx + rx; x++) {
        set(x, y, cz - rz, 'wool_white');
        set(x, y, cz + rz, 'wool_white');
      }
      for (let z = cz - rz; z <= cz + rz; z++) {
        set(cx - rx, y, z, 'wool_white');
        set(cx + rx, y, z, 'wool_white');
      }
    }
    // 4 Corner Floodlight Towers
    for (const [fx, fz] of [[-18, -14], [18, -14], [-18, 14], [18, 14]]) {
      for (let y = baseY + 8; y <= baseY + 14; y++) set(cx + fx, y, cz + fz, 'stone');
      set(cx + fx, baseY + 15, cz + fz, 'lamp');
      set(cx + fx + (fx < 0 ? 1 : -1), baseY + 15, cz + fz, 'lamp');
    }
    addSign(cx, baseY + 5, cz - 15, '🏟️ 서울월드컵경기장\n대한민국 축구 성지 · 상암 미니어처', 0);
  }

  // =========================================================================
  // 3. 🏯 경복궁 광화문 (Gyeongbokgung Gwanghwamun) at (-140, 36, -80)
  // =========================================================================
  {
    const cx = -140, baseY = 36, cz = -80;
    fill(cx - 16, baseY - 4, cz - 12, cx + 16, baseY, cz + 14, 'stone');
    fill(cx - 16, baseY + 1, cz - 12, cx + 16, baseY + 22, cz + 14, null);
    // Royal Granite Courtyard (South front plaza)
    for (let x = cx - 14; x <= cx + 14; x++) {
      for (let z = cz - 8; z <= cz + 12; z++) {
        set(x, baseY, z, (x % 3 === 0 || z % 3 === 0) ? 'cobble' : 'stone');
      }
    }
    // Stone Citadel Wall (석축, X = cx-12..cx+12, Z = cz-3..cz+3, Y = baseY+1..baseY+6)
    fill(cx - 12, baseY + 1, cz - 3, cx + 12, baseY + 6, cz + 3, 'stone');
    // 3 Iconic Arched Gates (홍예문: Center royal arch + Left & Right arches!)
    for (const [ax, aw, ah] of [[0, 2, 4], [-6, 1, 3], [6, 1, 3]]) {
      fill(cx + ax - aw, baseY + 1, cz - 3, cx + ax + aw, baseY + ah, cz + 3, null);
    }
    // White stone balustrade along top of wall (Y = baseY+7)
    for (let x = cx - 12; x <= cx + 12; x++) {
      set(x, baseY + 7, cz - 3, 'wool_white');
      set(x, baseY + 7, cz + 3, 'wool_white');
    }
    // Red Palace Pavilion (문루 1층 & 2층)
    fill(cx - 9, baseY + 7, cz - 2, cx + 9, baseY + 10, cz + 2, 'brick');
    fill(cx - 8, baseY + 8, cz - 1, cx + 8, baseY + 9, cz + 1, null);
    // Lower Curved Korean Roof (1층 처마)
    fill(cx - 11, baseY + 11, cz - 4, cx + 11, baseY + 11, cz + 4, 'cobble');
    // Upper Pavilion (2층 문루)
    fill(cx - 6, baseY + 12, cz - 2, cx + 6, baseY + 14, cz + 2, 'brick');
    // Upper Curved Roof (우진각지붕)
    fill(cx - 8, baseY + 15, cz - 3, cx + 8, baseY + 15, cz + 3, 'cobble');
    fill(cx - 6, baseY + 16, cz - 2, cx + 6, baseY + 16, cz + 2, 'cobble');
    fill(cx - 4, baseY + 17, cz - 1, cx + 4, baseY + 17, cz + 1, 'stone');
    for (const lx of [-10, 0, 10]) set(cx + lx, baseY + 8, cz + 4, 'lamp');
    addSign(cx, baseY + 7, cz + 4, '🏯 경복궁 광화문 (光化門)\n조선 왕궁 정문 미니어처', 2);
  }

  // =========================================================================
  // 4. 🗼 N서울타워 (Namsan Seoul Tower) at (0, 36, -110)
  // =========================================================================
  {
    const cx = 0, baseY = 36, cz = -110;
    // Terraced Namsan green hillock (Y = 36..42)
    for (let h = 0; h <= 6; h++) {
      const r = 14 - h;
      fill(cx - r, baseY + h, cz - r, cx + r, baseY + h, cz + r, h === 6 ? 'stone' : 'grass');
      if (h > 0) fill(cx - r + 1, baseY + h + 1, cz - r + 1, cx + r - 1, baseY + 56, cz + r - 1, null);
    }
    // South stairs climbing up Namsan hillock (Z = cz+8..cz+14)
    for (let s = 0; s < 6; s++) {
      for (let dx = -2; dx <= 2; dx++) {
        set(cx + dx, baseY + 1 + s, cz + 13 - s, 'stairs_stone', 0);
      }
    }
    const topY = baseY + 6; // 42
    // Colorful "사랑의 자물쇠" fence perimeter on terrace
    const lockCols = ['wool_red', 'wool_yellow', 'wool_blue', 'wool_white'];
    for (let d = -7; d <= 7; d++) {
      if (Math.abs(d) <= 2) continue;
      set(cx + d, topY + 1, cz + 7, lockCols[Math.abs(d) % 4]);
      set(cx + d, topY + 1, cz - 7, lockCols[Math.abs(d + 1) % 4]);
    }
    // Tower Base Pavilion (Y = 43..47)
    fill(cx - 4, topY + 1, cz - 4, cx + 4, topY + 5, cz + 4, 'wool_white');
    fill(cx - 3, topY + 2, cz - 3, cx + 3, topY + 4, cz + 3, 'glass');
    // Tall Cylindrical White Shaft (Y = 48..75)
    for (let y = topY + 6; y <= topY + 33; y++) {
      fill(cx - 1, y, cz - 1, cx + 1, y, cz + 1, 'wool_white');
    }
    // Iconic Glowing Observation Pod (Y = 76..81)
    fill(cx - 4, topY + 34, cz - 4, cx + 4, topY + 34, cz + 4, 'stone');
    fill(cx - 4, topY + 35, cz - 4, cx + 4, topY + 37, cz + 4, 'glass');
    fill(cx - 2, topY + 35, cz - 2, cx + 2, topY + 37, cz + 2, 'lamp');
    fill(cx - 4, topY + 38, cz - 4, cx + 4, topY + 38, cz + 4, 'wool_white');
    // Red-and-white Broadcast Spire (Y = 82..92)
    for (let y = topY + 39; y <= topY + 49; y++) {
      set(cx, y, cz, y % 2 === 0 ? 'wool_red' : 'wool_white');
    }
    set(cx, topY + 50, cz, 'lamp');
    addSign(cx, topY + 2, cz + 8, '🗼 N서울타워 (남산)\n서울의 상징 · 사랑의 자물쇠 전망대', 2);
  }

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');
  return { placed };
}

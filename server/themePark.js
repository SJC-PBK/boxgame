// Boxworld Dreamland Theme Park (놀이동산 테마 공원) at (-170, 36, 10)
// Footprint: X = -212..-128, Z = -32..52 (85x85) — 100% open untouched West meadow!
// Features 10 Rideable Attractions (animated & rideable via public/js/themePark.js):
// 1. 🎢 드래곤 롤러코스터  2. ⛵ 바이킹 해적선  3. 🎡 대관람차  4. 🎠 회전목마  5. 🚗 범퍼카 아레나
// 6. 🗼 자이로드롭  7. ☕ 회전 찻잔  8. 🎈 열기구 전망대  9. 🌊 후룸라이드 급류타기  10. 🚀 스페이스 로켓 그네

export const THEME_PARK_ORIGIN = { x: -170, y: 36, z: 10 };
export const THEME_PARK_BOUNDS = {
  minX: -214, maxX: -126,
  minY: 32,   maxY: 92,
  minZ: -34,  maxZ: 54
};

export function stampThemePark(store) {
  const ox = THEME_PARK_ORIGIN.x; // -170
  const oy = THEME_PARK_ORIGIN.y; // 36
  const oz = THEME_PARK_ORIGIN.z; // 10
  let placed = 0;

  const set = (x, y, z, id, facing = null) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'ThemePark');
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

  // 1. Level Grand Park Foundation (X = -212..-128, Z = -32..52, Y = 33..36) & clear sky above
  fill(ox - 42, oy - 3, oz - 42, ox + 42, oy, oz + 42, 'grass');
  fill(ox - 42, oy + 1, oz - 42, ox + 42, oy + 46, oz + 42, null);

  // Main Cross & Ring Festive Walkways (colorful stone + white/yellow accent borders)
  for (let x = ox - 38; x <= ox + 42; x++) {
    for (let z = oz - 3; z <= oz + 3; z++) {
      set(x, oy, z, (Math.abs(z - oz) === 3) ? 'wool_yellow' : ((x + z) % 2 === 0 ? 'wool_white' : 'stone'));
    }
  }
  for (let z = oz - 36; z <= oz + 38; z++) {
    for (let x = ox - 3; x <= ox + 3; x++) {
      set(x, oy, z, (Math.abs(x - ox) === 3) ? 'wool_yellow' : ((x + z) % 2 === 0 ? 'wool_white' : 'stone'));
    }
  }

  // Park Perimeter Decorative Fence + Glowing Street Lamps
  const fenceCols = ['wool_red', 'wool_yellow', 'wool_blue', 'wool_white'];
  for (let x = ox - 42; x <= ox + 42; x++) {
    set(x, oy + 1, oz - 42, fenceCols[Math.abs(x) % 4]);
    set(x, oy + 1, oz + 42, fenceCols[Math.abs(x) % 4]);
  }
  for (let z = oz - 42; z <= oz + 42; z++) {
    set(ox - 42, oy + 1, z, fenceCols[Math.abs(z) % 4]);
    if (Math.abs(z - oz) > 4) set(ox + 42, oy + 1, z, fenceCols[Math.abs(z) % 4]);
  }
  for (let d = -32; d <= 32; d += 16) {
    for (const [lx, lz] of [[ox + d, oz - 5], [ox + d, oz + 5], [ox - 5, oz + d], [ox + 5, oz + d]]) {
      set(lx, oy + 1, lz, 'wood');
      set(lx, oy + 2, lz, 'wood');
      set(lx, oy + 3, lz, 'lamp');
    }
  }

  // 2. Grand Rainbow Entrance Arch on East side (X = -128, Z = 5..15)
  for (const ez of [oz - 5, oz + 5]) {
    fill(ox + 42, oy + 1, ez, ox + 42, oy + 7, ez, 'wool_white');
    set(ox + 42, oy + 8, ez, 'lamp');
  }
  const archCols = ['wool_red', 'wool_yellow', 'wool_blue', 'wool_white'];
  for (let z = oz - 5; z <= oz + 5; z++) {
    set(ox + 42, oy + 7, z, archCols[Math.abs(z - oz) % 4]);
    if (Math.abs(z - oz) <= 3) set(ox + 42, oy + 8, z, 'wool_yellow');
  }
  addSign(ox + 43, oy + 5, oz, '🎡 BOXWORLD 드림랜드\n10가지 놀이기구 자유 탑승!\n(우클릭 또는 탑승 버튼)', 1);

  // 3. Central Musical Fountain Plaza at (-170, 36, 10)
  fill(ox - 4, oy, oz - 4, ox + 4, oy, oz + 4, 'wool_white');
  fill(ox - 3, oy + 1, oz - 3, ox + 3, oy + 1, oz + 3, 'stone');
  fill(ox - 2, oy + 1, oz - 2, ox + 2, oy + 1, oz + 2, 'water');
  fill(ox, oy + 1, oz, ox, oy + 4, oz, 'wool_blue');
  set(ox, oy + 5, oz, 'lamp');
  addSign(ox + 4, oy + 2, oz, '🎪 드림랜드 중앙 분수광장\n롤러코스터·바이킹·관람차·범퍼카\n자이로드롭·회전목마·후룸라이드!', 1);

  // 4. Ticket & Cotton-Candy Snack Kiosk near entrance (-136, 36, 18)
  fill(-139, oy, 16, -133, oy, 22, 'planks');
  fill(-139, oy + 1, 16, -133, oy + 3, 22, 'wool_red');
  fill(-138, oy + 1, 17, -134, oy + 3, 21, null);
  fill(-138, oy + 2, 16, -134, oy + 2, 16, null); // front counter window
  fill(-140, oy + 4, 15, -132, oy + 4, 23, 'wool_white');
  set(-136, oy + 3, 19, 'lamp');
  addSign(-136, oy + 3, 15, '🍿 드림랜드 매표소 & 솜사탕\n전 기구 무료 자유이용권!', 0);

  // 5. Ride Platforms & Ground Pads for all 10 Attractions!
  // Ride 1: 🎢 Dragon Roller Coaster Station (-192, 36, -14)
  fill(-197, oy, -17, -187, oy, -11, 'planks');
  fill(-197, oy + 1, -17, -187, oy + 1, -17, 'wool_red');
  addSign(-192, oy + 2, -10, '🎢 1. 드래곤 롤러코스터\n우클릭/버튼으로 탑승!', 2);

  // Ride 2: ⛵ Viking Pirate Ship Platform (-162, 36, -18)
  fill(-168, oy, -24, -156, oy, -12, 'stone');
  addSign(-162, oy + 2, -11, '⛵ 2. 바이킹 해적선\n우클릭/버튼으로 탑승!', 2);

  // Ride 3: 🎡 Giant Ferris Wheel Platform (-142, 36, -16)
  fill(-148, oy, -22, -136, oy, -10, 'wool_white');
  addSign(-142, oy + 2, -9, '🎡 3. 대관람차\n8개 곤돌라 파노라마 뷰!', 2);

  // Ride 4: 🎠 Carousel Platform (-192, 36, 10)
  fill(-198, oy, 4, -186, oy, 16, 'wool_white');
  addSign(-185, oy + 2, 10, '🎠 4. 회전목마\n우클릭/버튼으로 탑승!', 1);

  // Ride 5: 🚗 Bumper Car Neon Arena (-170, 36, 36)
  fill(-179, oy, 28, -161, oy, 44, 'stone');
  for (let x = -178; x <= -162; x++) {
    for (let z = 29; z <= 43; z++) {
      if ((x + z) % 2 === 0) set(x, oy, z, 'cobble');
    }
  }
  // Low neon arena bumper walls with front entrance gap
  for (let x = -179; x <= -161; x++) {
    if (Math.abs(x - (-170)) > 2) set(x, oy + 1, 28, 'wool_blue');
    set(x, oy + 1, 44, 'wool_blue');
  }
  for (let z = 28; z <= 44; z++) {
    set(-179, oy + 1, z, 'wool_red');
    set(-161, oy + 1, z, 'wool_red');
  }
  for (const [lx, lz] of [[-179, 28], [-161, 28], [-179, 44], [-161, 44]]) {
    set(lx, oy + 2, lz, 'wood'); set(lx, oy + 3, lz, 'lamp');
  }
  addSign(-170, oy + 2, 27, '🚗 5. 범퍼카 아레나\n신나는 충돌 범퍼카 탑승!', 0);

  // Ride 6: 🗼 Gyro Drop Tower Pad (-196, 36, 36)
  fill(-202, oy, 30, -190, oy, 42, 'stone');
  addSign(-189, oy + 2, 36, '🗼 6. 자이로드롭\n고공 수직 낙하 스릴!', 1);

  // Ride 7: ☕ Spinning Teacups Pad (-146, 36, 26)
  fill(-152, oy, 20, -140, oy, 32, 'wool_white');
  addSign(-153, oy + 2, 26, '☕ 7. 회전 찻잔\n빙글빙글 찻잔 탑승!', 3);

  // Ride 8: 🎈 Hot Air Balloon Pad (-142, 36, 42)
  fill(-147, oy, 37, -137, oy, 47, 'planks');
  addSign(-148, oy + 2, 42, '🎈 8. 열기구 전망대\n하늘 높이 두둥실!', 3);

  // Ride 9: 🌊 Log Flume Water Basin (-204, 36, 10)
  fill(-210, oy, 2, -200, oy, 18, 'stone');
  fill(-209, oy, 3, -201, oy, 17, 'water');
  addSign(-199, oy + 2, 10, '🌊 9. 후룸라이드 급류타기\n시원한 물보라 보트 탑승!', 1);

  // Ride 10: 🚀 Space Rocket Swing Pad (-180, 36, 22)
  fill(-185, oy, 17, -175, oy, 27, 'wool_white');
  addSign(-174, oy + 2, 22, '🚀 10. 스페이스 로켓 그네\n하늘을 나는 회전 그네!', 1);

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');
  return { placed };
}

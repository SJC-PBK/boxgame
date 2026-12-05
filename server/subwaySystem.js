// Automated Underground Seoul Metro System for Sandbox World (/world)
// - Station 1 (1역: 초원중앙역) at X=110, Z=-80
// - Station 2 (2역: 설원파크역) at X=195, Z=-80
// - Twin Tracks: Downbound (하행선 1역->2역, Z=-84) & Upbound (상행선 2역->1역, Z=-76)
// - 2 Underground Levels: Ground (Y=36) -> B1 Concourse & Ticket Gates (Y=29) -> B2 Island Platform & PSDs (Y=21)
// - Stairs + Up/Down Escalators + Accessible 3-Stop Elevators (1F <-> B1 <-> B2)
// - East Train Holding Depot (열차 대기소) & West Turnaround Loop
// - Automated 6-Car Line-2 Train running on an exact 2-minute (120s) cycle

export const SUBWAY_SURF_Y = 36;
export const SUBWAY_B1_Y = 29;
export const SUBWAY_B2_Y = 21;
export const SUBWAY_TRACK_Y = 22;

export const SUBWAY_DOWN_Z = -84; // 1역 -> 2역 (+X East)
export const SUBWAY_UP_Z = -76;   // 2역 -> 1역 (-X West)

export const SUBWAY_WEST_TURN_X = 86;
export const SUBWAY_EAST_TURN_X = 228;

export const SUBWAY_STATIONS = [
  {
    id: 'subway_s1',
    num: 1,
    name: '1역 초원중앙역',
    shortName: '초원중앙역',
    cx: 110,
    zCenter: -80,
    downStopX: 113, // 6-car head X when stopped on Downbound (+X)
    upStopX: 107,   // 6-car head X when stopped on Upbound (-X)
    psdXs: [104, 106, 108, 110, 112, 114]
  },
  {
    id: 'subway_s2',
    num: 2,
    name: '2역 설원파크역',
    shortName: '설원파크역',
    cx: 195,
    zCenter: -80,
    downStopX: 198,
    upStopX: 192,
    psdXs: [189, 191, 193, 195, 197, 199]
  }
];

// Full protected bounding box covering both stations, ground entrances, tunnels, and both turnaround depots
export const SUBWAY_BOUNDS = {
  minX: 81,
  maxX: 234,
  minY: 19,
  maxY: 44,
  minZ: -88,
  maxZ: -58
};

export function isInsideSubwayProtection(x, y, z) {
  return (
    x >= SUBWAY_BOUNDS.minX && x <= SUBWAY_BOUNDS.maxX &&
    y >= SUBWAY_BOUNDS.minY && y <= SUBWAY_BOUNDS.maxY &&
    z >= SUBWAY_BOUNDS.minZ && z <= SUBWAY_BOUNDS.maxZ
  );
}

// Accessible 3-stop Elevator configs (1F 지상 <-> B1 대합실 <-> B2 승강장) for both stations
export const SUBWAY_ELEVATOR_CONFIGS = SUBWAY_STATIONS.map((st) => ({
  id: st.id,
  name: `${st.shortName} 엘리베이터`,
  minX: st.cx - 10,
  maxX: st.cx - 8,   // 2 blocks wide (cx-10 .. cx-9)
  minZ: -81,
  maxZ: -78,         // 3 blocks deep (-81 .. -79)
  doorX: st.cx - 8,  // Doors open East (+X) onto Ground plaza, B1 concourse, and B2 island platform!
  doorZs: [-81, -80],
  doorFacing: 1,
  buttonX: st.cx - 7,
  buttonZ: -79,
  floors: [
    { floor: 1, label: 'B2 승강장', y: SUBWAY_B2_Y },
    { floor: 2, label: 'B1 대합실', y: SUBWAY_B1_Y },
    { floor: 3, label: '지상 1F',   y: SUBWAY_SURF_Y }
  ]
}));

export function stampSubwaySystem(store) {
  let count = 0;
  const set = (x, y, z, id, facing = undefined) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'SubwaySystem');
    if (facing !== undefined) store.setFacing(x, y, z, facing & 3);
    count++;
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
  const addSign = (x, y, z, text, facing = 2) => {
    set(x, y, z, 'sign_fixed', facing);
    store.signs[`${x},${y},${z}`] = { x, y, z, text, author: '서울메트로', fixed: true, facing };
  };

  // =========================================================================
  // 1. TWIN UNDERGROUND TUNNELS + EAST DEPOT + WEST TURNAROUND LOOP (B2)
  // =========================================================================
  // Excavate outer concrete shell for entire track corridor (X = 83..232, Z = -86..-74, Y = 20..27)
  // For twin tunnels between stations (X = 123..182), keep a dividing wall at Z = -80.. -80!
  // First build West Turnaround (X = 83..98) and East Holding Depot (X = 207..232)
  for (const [x1, x2, isDepot] of [[83, 98, false], [207, 232, true]]) {
    fill(x1, SUBWAY_B2_Y - 1, -87, x2, SUBWAY_B2_Y + 6, -73, 'stone');
    fill(x1 + 1, SUBWAY_B2_Y + 1, -86, x2 - 1, SUBWAY_B2_Y + 5, -74, null);
    fill(x1 + 1, SUBWAY_B2_Y, -86, x2 - 1, SUBWAY_B2_Y, -74, 'cobble');
    // Bright ceiling lamps in depot/turnaround
    for (let x = x1 + 3; x <= x2 - 3; x += 5) {
      set(x, SUBWAY_B2_Y + 5, -84, 'lamp');
      set(x, SUBWAY_B2_Y + 5, -76, 'lamp');
      if (isDepot) set(x, SUBWAY_B2_Y + 5, -80, 'lamp');
    }
    if (isDepot) {
      // Depot inspection walkway & sign
      fill(x1 + 2, SUBWAY_B2_Y, -82, x2 - 5, SUBWAY_B2_Y, -78, 'stone');
      fill(x1 + 2, SUBWAY_B2_Y + 1, -80, x2 - 6, SUBWAY_B2_Y + 1, -80, 'wool_green');
      addSign(x1 + 4, SUBWAY_B2_Y + 2, -80, '🚇 지하철 열차 대기소\n회차 · 2분 자동 운행\n(관리자 전용 구역)', 3);
    }
  }

  // Twin tunnels between Station 1 (X=122) and Station 2 (X=183)
  for (const tz of [SUBWAY_DOWN_Z, SUBWAY_UP_Z]) {
    fill(122, SUBWAY_B2_Y, tz - 2, 183, SUBWAY_B2_Y + 6, tz + 2, 'stone');
    fill(122, SUBWAY_B2_Y + 1, tz - 1, 183, SUBWAY_B2_Y + 4, tz + 1, null);
    fill(122, SUBWAY_B2_Y, tz - 1, 183, SUBWAY_B2_Y, tz + 1, 'cobble');
    // Line-2 emerald accent stripe along tunnel wall + ceiling lights
    for (let x = 123; x <= 182; x++) {
      set(x, SUBWAY_B2_Y + 2, tz === SUBWAY_DOWN_Z ? tz - 2 : tz + 2, 'wool_green');
      if (x % 8 === 0) set(x, SUBWAY_B2_Y + 4, tz, 'lamp');
    }
  }

  // =========================================================================
  // 2. BUILD BOTH STATIONS (1역 초원중앙역 & 2역 설원파크역)
  // =========================================================================
  for (const st of SUBWAY_STATIONS) {
    const cx = st.cx;
    const minX = cx - 12;
    const maxX = cx + 12;

    // --- 2A. B2 Platform Hall (Y = 21..27, X = cx-12..cx+12, Z = -86..-74) ---
    fill(minX, SUBWAY_B2_Y, -87, maxX, SUBWAY_B2_Y + 6, -73, 'stone');
    fill(minX + 1, SUBWAY_B2_Y + 1, -85, maxX - 1, SUBWAY_B2_Y + 5, -75, null);
    // Track beds
    fill(minX, SUBWAY_B2_Y, -85, maxX, SUBWAY_B2_Y, -84, 'cobble');
    fill(minX, SUBWAY_B2_Y, -76, maxX, SUBWAY_B2_Y, -75, 'cobble');
    // Open tunnel portals at East/West ends of both tracks
    for (const tz of [SUBWAY_DOWN_Z, SUBWAY_UP_Z]) {
      fill(minX, SUBWAY_B2_Y + 1, tz - 1, minX, SUBWAY_B2_Y + 4, tz + 1, null);
      fill(maxX, SUBWAY_B2_Y + 1, tz - 1, maxX, SUBWAY_B2_Y + 4, tz + 1, null);
    }

    // Island Platform Floor (Z = -83..-77, Y = 21)
    fill(minX + 1, SUBWAY_B2_Y, -83, maxX - 1, SUBWAY_B2_Y, -77, 'wool_white');
    // Yellow tactile warning line along both edges (Z = -82 and Z = -78)
    fill(minX + 2, SUBWAY_B2_Y, -82, maxX - 2, SUBWAY_B2_Y, -82, 'wool_yellow');
    fill(minX + 2, SUBWAY_B2_Y, -78, maxX - 2, SUBWAY_B2_Y, -78, 'wool_yellow');

    // Platform Ceiling Lights & Line-2 Emerald Header
    for (let x = minX + 3; x <= maxX - 3; x += 4) {
      set(x, SUBWAY_B2_Y + 5, -82, 'lamp');
      set(x, SUBWAY_B2_Y + 5, -80, 'lamp');
      set(x, SUBWAY_B2_Y + 5, -78, 'lamp');
    }

    // Seoul Metro Platform Screen Doors (PSD) on BOTH sides (Z = -83 Downbound & Z = -77 Upbound)
    const psdSet = new Set(st.psdXs);
    for (const pz of [-83, -77]) {
      const fDir = pz === -83 ? 2 : 0;
      for (let x = minX + 1; x <= maxX - 1; x++) {
        // Emerald Line-2 top header beam at Y = 24
        set(x, SUBWAY_B2_Y + 3, pz, 'wool_green');
        if (psdSet.has(x)) {
          set(x, SUBWAY_B2_Y + 1, pz, 'psd_closed', fDir);
          set(x, SUBWAY_B2_Y + 2, pz, 'psd_closed', fDir);
        } else {
          set(x, SUBWAY_B2_Y + 1, pz, 'glass');
          set(x, SUBWAY_B2_Y + 2, pz, 'glass');
        }
      }
    }

    // Station Nameplates & Track Direction Signs on B2 Platform
    const downDest = st.num === 1 ? '설원파크역 방면' : '열차 대기소 방면';
    const upDest = st.num === 2 ? '초원중앙역 방면' : '회차선 방면';
    addSign(cx - 5, SUBWAY_B2_Y + 3, -82, `🚇 ${st.name}\n▼ 하행선 (${downDest})\n2분 간격 자동 운행`, 2);
    addSign(cx + 5, SUBWAY_B2_Y + 3, -78, `🚇 ${st.name}\n▲ 상행선 (${upDest})\n2분 간격 자동 운행`, 0);

    // --- 2B. B1 Concourse Hall (Y = 29..34, X = cx-11..cx+11, Z = -84..-71) ---
    fill(cx - 12, SUBWAY_B1_Y, -85, cx + 12, SUBWAY_B1_Y + 6, -70, 'stone');
    fill(cx - 11, SUBWAY_B1_Y + 1, -84, cx + 11, SUBWAY_B1_Y + 5, -71, null);
    fill(cx - 11, SUBWAY_B1_Y, -84, cx + 11, SUBWAY_B1_Y, -71, 'wool_white');
    // Bright B1 ceiling lamps
    for (let x = cx - 9; x <= cx + 9; x += 6) {
      for (const lz of [-82, -77, -73]) {
        set(x, SUBWAY_B1_Y + 5, lz, 'lamp');
      }
    }

    // Ticket Gate Barrier Line across Z = -76 (separates Unpaid South Z=-75..-71 from Paid North Z=-84..-77)
    for (let x = cx - 11; x <= cx + 11; x++) {
      if (x <= cx - 7) continue; // Leave corridor clear for accessible elevator on West side!
      if (x === cx - 3 || x === cx - 1 || x === cx + 1 || x === cx + 3) {
        set(x, SUBWAY_B1_Y + 1, -76, 'subway_gate_closed', 0);
        set(x, SUBWAY_B1_Y + 2, -76, null);
      } else {
        set(x, SUBWAY_B1_Y + 1, -76, 'glass');
        set(x, SUBWAY_B1_Y + 2, -76, 'glass');
      }
    }
    addSign(cx, SUBWAY_B1_Y + 3, -76, `💳 교통카드 개찰구\n개찰구 우클릭: 카드 태그\n(삑! 문이 열립니다)`, 2);
    addSign(cx + 6, SUBWAY_B1_Y + 2, -75, `🚇 ${st.name} B1 대합실\n▼ 승강장: 에스컬레이터·계단\n♿ 엘리베이터: 서쪽(왼쪽)`, 2);

    // --- 2C. B1 (Y=29) <-> B2 (Y=21) Stairs + Up/Down Escalators (8 steps, X = cx-2..cx+5, Z = -81..-79) ---
    // Cut stairwell void through B1 floor (Y=29) and B2 ceiling (Y=27..28)
    fill(cx - 2, SUBWAY_B2_Y + 2, -81, cx + 6, SUBWAY_B1_Y + 4, -79, null);
    // Safety glass railings around B1 opening
    for (let x = cx - 2; x <= cx + 6; x++) {
      set(x, SUBWAY_B1_Y + 1, -82, 'glass');
      set(x, SUBWAY_B1_Y + 1, -78, 'glass');
    }
    set(cx + 6, SUBWAY_B1_Y + 1, -81, 'glass');
    set(cx + 6, SUBWAY_B1_Y + 1, -80, 'glass');
    set(cx + 6, SUBWAY_B1_Y + 1, -79, 'glass');

    // 8 steps descending East (+X) from Y=29 (X=cx-2) down to Y=22 (X=cx+5), landing on B2 platform (Y=21) at X=cx+6
    // Facing 3 (-X West): high side is West, low side is East!
    for (let s = 0; s < 8; s++) {
      const sx = cx - 2 + s;
      const sy = SUBWAY_B1_Y - s; // 29, 28, 27, 26, 25, 24, 23, 22
      // Clear headroom above each step
      for (let hy = sy + 1; hy <= sy + 4; hy++) {
        set(sx, hy, -81, null);
        set(sx, hy, -80, null);
        set(sx, hy, -79, null);
      }
      set(sx, sy, -81, 'stairs_stone', 3);    // Regular stairs
      set(sx, sy, -80, 'escalator_down', 3);  // Down Escalator (B1 -> B2)
      set(sx, sy, -79, 'escalator_up', 3);    // Up Escalator (B2 -> B1)
      // Solid underside support
      if (sy - 1 > SUBWAY_B2_Y) {
        set(sx, sy - 1, -81, 'stone');
        set(sx, sy - 1, -80, 'stone');
        set(sx, sy - 1, -79, 'stone');
      }
    }
    addSign(cx - 3, SUBWAY_B1_Y + 2, -80, '🔽 승강장(B2) 내려가는 곳\n에스컬레이터 · 계단', 3);
    addSign(cx + 7, SUBWAY_B2_Y + 2, -79, '🔼 대합실(B1) 올라가는 곳\n에스컬레이터 · 계단', 1);

    // --- 2D. Ground Plaza (Y=36) & Entrance Canopy + Ground <-> B1 Stairs & Escalators ---
    // Level a clean ground plaza around entrance & elevator (X = cx-12..cx+8, Z = -83..-60, Y = 36)
    // Keep Y=35..36 solid slab (never overwrite B1 interior Y=30..34!)
    fill(cx - 12, SUBWAY_SURF_Y - 1, -83, cx + 8, SUBWAY_SURF_Y, -60, 'stone');
    fill(cx - 12, SUBWAY_SURF_Y + 1, -83, cx + 8, SUBWAY_SURF_Y + 6, -60, null);
    // Decorative sidewalk pattern on ground plaza
    for (let x = cx - 11; x <= cx + 7; x++) {
      for (let z = -82; z <= -61; z++) {
        set(x, SUBWAY_SURF_Y, z, (x + z) % 2 === 0 ? 'cobble' : 'stone');
      }
    }
    // Skirt around outer plaza perimeter (South of B1 only, Z=-69..-59) to blend smoothly with terrain
    for (let y = SUBWAY_SURF_Y - 3; y < SUBWAY_SURF_Y; y++) {
      fill(cx - 13, y, -69, cx + 9, y, -59, 'dirt');
    }

    // Ground -> B1 Stairs & Escalators (7 steps descending North -Z from Z=-65 Y=36 down to Z=-71 Y=30, landing at Z=-72 Y=29)
    // Facing 2 (+Z South): high side is South, low side is North!
    // Solid stone side walls on X=cx-2 & X=cx+2 + solid threshold at Z=-64 so ZERO pit gaps exist!
    fill(cx - 2, SUBWAY_B1_Y, -72, cx - 2, SUBWAY_SURF_Y, -64, 'stone');
    fill(cx + 2, SUBWAY_B1_Y, -72, cx + 2, SUBWAY_SURF_Y, -64, 'stone');
    fill(cx - 1, SUBWAY_SURF_Y - 1, -64, cx + 1, SUBWAY_SURF_Y, -64, 'stone');
    fill(cx - 1, SUBWAY_SURF_Y + 1, -64, cx + 1, SUBWAY_SURF_Y + 3, -64, null);
    // Landing doorway headroom at Z=-72 (Y=30..34)
    fill(cx - 1, SUBWAY_B1_Y + 1, -72, cx + 1, SUBWAY_SURF_Y, -72, null);
    for (let s = 0; s < 7; s++) {
      const sz = -65 - s;           // -65..-71
      const sy = SUBWAY_SURF_Y - s; // 36..30
      // Solid support all the way down to B1 floor under each step
      if (sy - 1 >= SUBWAY_B1_Y) {
        fill(cx - 1, SUBWAY_B1_Y, sz, cx + 1, sy - 1, sz, 'stone');
      }
      // Clear full headroom above each step
      fill(cx - 1, sy + 1, sz, cx + 1, SUBWAY_SURF_Y + 3, sz, null);
      set(cx - 1, sy, sz, 'stairs_stone', 2);   // Regular stairs
      set(cx,     sy, sz, 'escalator_down', 2); // Down Escalator (Ground -> B1)
      set(cx + 1, sy, sz, 'escalator_up', 2);   // Up Escalator (B1 -> Ground)
    }

    // Sleek Seoul Metro Glass Entrance Canopy over Z = -72..-64, X = cx-2..cx+2
    for (let z = -72; z <= -64; z++) {
      for (let y = SUBWAY_SURF_Y + 1; y <= SUBWAY_SURF_Y + 3; y++) {
        set(cx - 2, y, z, 'glass');
        set(cx + 2, y, z, 'glass');
      }
      for (let x = cx - 2; x <= cx + 2; x++) {
        set(x, SUBWAY_SURF_Y + 4, z, (x === cx - 2 || x === cx + 2) ? 'wool_green' : 'glass');
      }
    }
    // Back glass wall at North end of canopy (Z = -72)
    for (let x = cx - 2; x <= cx + 2; x++) {
      for (let y = SUBWAY_SURF_Y + 1; y <= SUBWAY_SURF_Y + 3; y++) {
        set(x, y, -72, 'glass');
      }
    }
    // Portal arch & lamps at South entrance (Z = -64)
    set(cx - 2, SUBWAY_SURF_Y + 1, -64, 'wool_green');
    set(cx - 2, SUBWAY_SURF_Y + 2, -64, 'wool_green');
    set(cx - 2, SUBWAY_SURF_Y + 3, -64, 'wool_green');
    set(cx + 2, SUBWAY_SURF_Y + 1, -64, 'wool_green');
    set(cx + 2, SUBWAY_SURF_Y + 2, -64, 'wool_green');
    set(cx + 2, SUBWAY_SURF_Y + 3, -64, 'wool_green');
    for (let x = cx - 2; x <= cx + 2; x++) set(x, SUBWAY_SURF_Y + 4, -64, 'wool_green');
    set(cx, SUBWAY_SURF_Y + 4, -65, 'lamp');
    set(cx, SUBWAY_SURF_Y + 4, -69, 'lamp');
    addSign(cx, SUBWAY_SURF_Y + 3, -63, `🚇 2호선 ${st.name}\n1번 출구 (에스컬레이터·계단)\n♿ 엘리베이터: 왼쪽 유리부스`, 2);

    // --- 2E. Accessible 3-Stop Elevator Shaft (X = cx-11..cx-8, Z = -82..-78, Y = 21..40) ---
    // Clear interior shaft (X = cx-10..cx-9, Z = -81..-79) from B2 (Y=22) to Ground roof (Y=40)
    fill(cx - 11, SUBWAY_B2_Y, -82, cx - 8, SUBWAY_SURF_Y + 4, -78, 'glass');
    fill(cx - 10, SUBWAY_B2_Y + 1, -81, cx - 9, SUBWAY_SURF_Y + 3, -79, null);
    fill(cx - 11, SUBWAY_B2_Y, -82, cx - 8, SUBWAY_B2_Y, -78, 'stone');
    fill(cx - 11, SUBWAY_SURF_Y + 4, -82, cx - 8, SUBWAY_SURF_Y + 4, -78, 'wool_green');
    set(cx - 9, SUBWAY_SURF_Y + 3, -80, 'lamp');

    // Elevator doors & blue call buttons on all 3 stops: B2 (Y=21), B1 (Y=29), Ground 1F (Y=36)
    const stops = [
      { y: SUBWAY_B2_Y, label: 'B2 승강장' },
      { y: SUBWAY_B1_Y, label: 'B1 대합실' },
      { y: SUBWAY_SURF_Y, label: '지상 1F' }
    ];
    for (const stop of stops) {
      const openInit = stop.y === SUBWAY_SURF_Y ? 'door_iron_open' : 'door_iron_closed';
      for (const dz of [-81, -80]) {
        set(cx - 8, stop.y + 1, dz, openInit, 1);
        set(cx - 8, stop.y + 2, dz, openInit, 1);
      }
      // Call button right next to door at (cx-7, stop.y+2, -79)
      set(cx - 7, stop.y + 2, -79, 'btn_blue', 1);
      addSign(cx - 7, stop.y + 3, -80, `♿ 엘리베이터 (${stop.label})\n우클릭 호출 · [1]B2 [2]B1 [3]지상`, 1);
    }
  }

  // =========================================================================
  // 3. CONTINUOUS CLOSED DOUBLE-TRACK RAIL LOOP AT Y = 22
  // =========================================================================
  // Downbound straight: Z = -84, X = 87..227 (facing 1 = East)
  for (let x = SUBWAY_WEST_TURN_X + 1; x <= SUBWAY_EAST_TURN_X - 1; x++) {
    set(x, SUBWAY_TRACK_Y, SUBWAY_DOWN_Z, 'rail_straight', 1);
  }
  // Upbound straight: Z = -76, X = 87..227 (facing 3 = West)
  for (let x = SUBWAY_WEST_TURN_X + 1; x <= SUBWAY_EAST_TURN_X - 1; x++) {
    set(x, SUBWAY_TRACK_Y, SUBWAY_UP_Z, 'rail_straight', 3);
  }
  // East Turnaround U-turn (X = 228, Z = -84 -> -76)
  // Curve at (228, -84): connects West (3) & South (2) -> facing 2
  set(SUBWAY_EAST_TURN_X, SUBWAY_TRACK_Y, SUBWAY_DOWN_Z, 'rail_curve', 2);
  for (let z = SUBWAY_DOWN_Z + 1; z <= SUBWAY_UP_Z - 1; z++) {
    set(SUBWAY_EAST_TURN_X, SUBWAY_TRACK_Y, z, 'rail_straight', 2);
  }
  // Curve at (228, -76): connects North (0) & West (3) -> facing 3
  set(SUBWAY_EAST_TURN_X, SUBWAY_TRACK_Y, SUBWAY_UP_Z, 'rail_curve', 3);

  // West Turnaround U-turn (X = 86, Z = -76 -> -84)
  // Curve at (86, -76): connects East (1) & North (0) -> facing 0
  set(SUBWAY_WEST_TURN_X, SUBWAY_TRACK_Y, SUBWAY_UP_Z, 'rail_curve', 0);
  for (let z = SUBWAY_DOWN_Z + 1; z <= SUBWAY_UP_Z - 1; z++) {
    set(SUBWAY_WEST_TURN_X, SUBWAY_TRACK_Y, z, 'rail_straight', 0);
  }
  // Curve at (86, -84): connects South (2) & East (1) -> facing 1
  set(SUBWAY_WEST_TURN_X, SUBWAY_TRACK_Y, SUBWAY_DOWN_Z, 'rail_curve', 1);

  return count;
}

// =========================================================================
// 4. AUTOMATED 6-CAR SUBWAY LOOP & PSD CONTROLLER (EXACT 2-MINUTE CYCLE!)
// =========================================================================
const SUBWAY_TRAIN_ID = 'subway-line2-1';
const SUBWAY_CYCLE_SEC = 120; // 2분 (120초) 단위 자동 운행!
const SUBWAY_CARS = 6;        // 총 6량 (선두차 1 + 객차 5)!
const SUBWAY_SPEED = 9.5;     // blocks/sec

// Build the exact ordered 300-tile closed rail loop (clockwise: East along Z=-84, South at X=228, West along Z=-76, North at X=86)
function buildClosedSubwayLoop() {
  const tiles = [];
  // 1) Downbound East (+X, dir=1) along Z=-84, X = 86..227
  for (let x = SUBWAY_WEST_TURN_X; x < SUBWAY_EAST_TURN_X; x++) {
    tiles.push({ x, y: SUBWAY_TRACK_Y, z: SUBWAY_DOWN_Z, dir: 1 });
  }
  // 2) East Depot Turn South (+Z, dir=2) along X=228, Z = -84..-77
  for (let z = SUBWAY_DOWN_Z; z < SUBWAY_UP_Z; z++) {
    tiles.push({ x: SUBWAY_EAST_TURN_X, y: SUBWAY_TRACK_Y, z, dir: 2 });
  }
  // 3) Upbound West (-X, dir=3) along Z=-76, X = 228..87
  for (let x = SUBWAY_EAST_TURN_X; x > SUBWAY_WEST_TURN_X; x--) {
    tiles.push({ x, y: SUBWAY_TRACK_Y, z: SUBWAY_UP_Z, dir: 3 });
  }
  // 4) West Turnaround North (-Z, dir=0) along X=86, Z = -76..-83
  for (let z = SUBWAY_UP_Z; z > SUBWAY_DOWN_Z; z--) {
    tiles.push({ x: SUBWAY_WEST_TURN_X, y: SUBWAY_TRACK_Y, z, dir: 0 });
  }
  return tiles;
}

const YAW_FOR_DIR = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];

export class SubwayController {
  constructor(store, trainManager, broadcastFn) {
    this.store = store;
    this.trainManager = trainManager;
    this.broadcast = broadcastFn;
    this.loop = buildClosedSubwayLoop();
    this.loopLen = this.loop.length; // 300 tiles

    // Key loop indices
    this.idxS1Down = this.loop.findIndex(t => t.x === SUBWAY_STATIONS[0].downStopX && t.z === SUBWAY_DOWN_Z); // 27
    this.idxS2Down = this.loop.findIndex(t => t.x === SUBWAY_STATIONS[1].downStopX && t.z === SUBWAY_DOWN_Z); // 112
    this.idxDepot  = this.loop.findIndex(t => t.x === 225 && t.z === SUBWAY_DOWN_Z);                          // 139
    this.idxS2Up   = this.loop.findIndex(t => t.x === SUBWAY_STATIONS[1].upStopX && t.z === SUBWAY_UP_Z);     // 186
    this.idxS1Up   = this.loop.findIndex(t => t.x === SUBWAY_STATIONS[0].upStopX && t.z === SUBWAY_UP_Z);     // 271

    // Exact 120-second schedule waypoints: [timeSec, loopDistance]
    // Total distance = 300 tiles (wraps cleanly from idxS1Down back to idxS1Down + 300!)
    const d0 = this.idxS1Down;
    const d1 = this.idxS2Down;
    const dDepot = this.idxDepot;
    const d2 = this.idxS2Up;
    const d3 = this.idxS1Up;
    const dEnd = this.idxS1Down + this.loopLen;

    this.schedule = [
      { t: 0,   d: d0,     psd: 's1_down', phase: '1역 초원중앙역 (하행) 승하차 중' },
      { t: 18,  d: d0,     psd: null,      phase: '1역 → 2역 하행 운행 중' },
      { t: 28,  d: d1,     psd: 's2_down', phase: '2역 설원파크역 (하행) 승하차 중' },
      { t: 46,  d: d1,     psd: null,      phase: '2역 → 열차 대기소 이동 중' },
      { t: 50,  d: dDepot, psd: null,      phase: '열차 대기소 대기 · 회차 준비' },
      { t: 62,  d: dDepot, psd: null,      phase: '열차 대기소 → 2역 상행 진입 중' },
      { t: 68,  d: d2,     psd: 's2_up',   phase: '2역 설원파크역 (상행) 승하차 중' },
      { t: 86,  d: d2,     psd: null,      phase: '2역 → 1역 상행 운행 중' },
      { t: 96,  d: d3,     psd: 's1_up',   phase: '1역 초원중앙역 (상행) 승하차 중' },
      { t: 114, d: d3,     psd: null,      phase: '1역 회차선 이동 중' },
      { t: 120, d: dEnd,   psd: 's1_down', phase: '1역 초원중앙역 (하행) 도착' }
    ];

    this.activePsdKey = null;
    this.startEpoch = Date.now();
    this.ensureTrain();
  }

  ensureTrain() {
    let t = this.trainManager.trains.get(SUBWAY_TRAIN_ID);
    if (!t) {
      const startTile = this.loop[this.idxS1Down];
      t = {
        id: SUBWAY_TRAIN_ID,
        owner: '서울메트로',
        systemSubway: true,
        lineId: 'line2',
        lineColor: '#00A84D',
        cars: SUBWAY_CARS,
        moving: false,
        speed: SUBWAY_SPEED,
        dir: startTile.dir,
        progress: 0,
        path: [startTile],
        riderId: null,
        riderName: null,
        phaseText: '1역 초원중앙역 (하행) 승하차 중'
      };
      this.trainManager.trains.set(SUBWAY_TRAIN_ID, t);
    } else {
      t.systemSubway = true;
      t.owner = '서울메트로';
      t.lineId = 'line2';
      t.lineColor = '#00A84D';
      t.cars = SUBWAY_CARS;
    }
    this._syncTrainPose(this.idxS1Down, false, '1역 초원중앙역 (하행) 승하차 중');
  }

  _setPsdState(psdKey) {
    if (this.activePsdKey === psdKey) return;
    const changes = [];
    const applyPsd = (key, open) => {
      if (!key) return;
      const [stKey, dirKey] = key.split('_');
      const st = stKey === 's1' ? SUBWAY_STATIONS[0] : SUBWAY_STATIONS[1];
      const pz = dirKey === 'down' ? -83 : -77;
      const fDir = dirKey === 'down' ? 2 : 0;
      const blk = open ? 'psd_open' : 'psd_closed';
      for (const x of st.psdXs) {
        for (const dy of [1, 2]) {
          const y = SUBWAY_B2_Y + dy;
          this.store.setBlock(x, y, pz, blk, 'SubwayPSD');
          this.store.setFacing(x, y, pz, fDir);
          changes.push({ x, y, z: pz, block: blk, facing: fDir });
        }
      }
    };
    if (this.activePsdKey) applyPsd(this.activePsdKey, false);
    if (psdKey) applyPsd(psdKey, true);
    this.activePsdKey = psdKey;
    if (changes.length > 0) {
      this.broadcast({ type: 'blocks_batch', changes, by: 'SubwayPSD' }, null, 'sandbox');
    }
  }

  _sampleLoop(dist) {
    const wrapped = ((dist % this.loopLen) + this.loopLen) % this.loopLen;
    const i0 = Math.floor(wrapped);
    const frac = wrapped - i0;
    const i1 = (i0 + 1) % this.loopLen;
    const a = this.loop[i0];
    const b = this.loop[i1];
    return {
      x: a.x + (b.x - a.x) * frac + 0.5,
      y: a.y + 0.14,
      z: a.z + (b.z - a.z) * frac + 0.5,
      yaw: YAW_FOR_DIR[a.dir] ?? 0,
      tile: a
    };
  }

  _syncTrainPose(headDist, isMoving, phaseText) {
    const t = this.trainManager.trains.get(SUBWAY_TRAIN_ID);
    if (!t) return;
    const units = [];
    const totalUnits = SUBWAY_CARS; // 6량!
    for (let u = 0; u < totalUnits; u++) {
      const sample = this._sampleLoop(headDist - u * 1.18);
      units.push({ x: sample.x, y: sample.y, z: sample.z, yaw: sample.yaw });
    }
    const headSample = this._sampleLoop(headDist);
    t.moving = isMoving;
    t.dir = headSample.tile.dir;
    t.path = [headSample.tile];
    t.progress = 0;
    t.customUnits = units;
    t.phaseText = phaseText;
  }

  tick() {
    const elapsedSec = ((Date.now() - this.startEpoch) / 1000) % SUBWAY_CYCLE_SEC;
    let segIdx = 0;
    for (let i = 0; i < this.schedule.length - 1; i++) {
      if (elapsedSec >= this.schedule[i].t && elapsedSec < this.schedule[i + 1].t) {
        segIdx = i;
        break;
      }
    }
    const a = this.schedule[segIdx];
    const b = this.schedule[segIdx + 1];
    const span = Math.max(0.001, b.t - a.t);
    const u = Math.max(0, Math.min(1, (elapsedSec - a.t) / span));
    const isMoving = Math.abs(b.d - a.d) > 0.01;
    // Smooth ease-in-out when starting/stopping at stations
    const ease = isMoving ? (u < 0.15 ? (u / 0.15) * 0.08 + u * 0.92 : u) : 0;
    const curDist = isMoving ? (a.d + (b.d - a.d) * ease) : a.d;

    this._setPsdState(isMoving ? null : a.psd);
    this._syncTrainPose(curDist, isMoving, a.phase);
    return isMoving;
  }
}

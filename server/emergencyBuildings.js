// 3-Story Police Station (경찰서) & 3-Story Fire Station (소방서) for Sandbox World (/world)
// - Police Station at (106, 38, 92): 2-bay garage with 2 enterable police cars, 1F lobby/waiting, 2F offices, 3F 112 command/lounge, Rooftop Helipad + Police Helicopter
// - Fire Station at (166, 38, 92): 3-bay garage with 2 enterable fire trucks + 1 enterable 119 ambulance, 1F lobby/waiting, 2F offices, 3F standby lounge, Rooftop Helipad + Fire Helicopter

export const POLICE_ORIGIN = { x: 106, y: 38, z: 92 }; // W=28 (106..133), D=20 (92..111)
export const FIRE_ORIGIN   = { x: 166, y: 38, z: 92 }; // W=34 (166..199), D=20 (92..111)
export const ROOF_Y = 53; // 3 floors × 5 blocks high (38 -> 43 -> 48 -> 53)
export const SKY_Y  = 82; // Scenic sky hover altitude (+29 blocks above roof!)

export const EMERGENCY_HELI_CONFIGS = [
  {
    id: 'heli_police',
    kind: 'helicopter',
    theme: 'police',
    name: '경찰 헬기 (POLICE)',
    minX: POLICE_ORIGIN.x + 9,  // 115
    maxX: POLICE_ORIGIN.x + 13, // 119 (4×4 cabin/pad footprint)
    minZ: POLICE_ORIGIN.z + 7,  // 99
    maxZ: POLICE_ORIGIN.z + 11, // 103
    buttonX: POLICE_ORIGIN.x + 15,
    buttonZ: POLICE_ORIGIN.z + 10,
    floors: [
      { floor: 1, label: '🛬 옥상 착륙', y: ROOF_Y },
      { floor: 2, label: '🚁 상공 이륙', y: SKY_Y }
    ]
  },
  {
    id: 'heli_fire',
    kind: 'helicopter',
    theme: 'fire',
    name: '119 소방 헬기',
    minX: FIRE_ORIGIN.x + 12,   // 178
    maxX: FIRE_ORIGIN.x + 16,   // 182
    minZ: FIRE_ORIGIN.z + 7,    // 99
    maxZ: FIRE_ORIGIN.z + 11,   // 103
    buttonX: FIRE_ORIGIN.x + 18,
    buttonZ: FIRE_ORIGIN.z + 10,
    floors: [
      { floor: 1, label: '🛬 옥상 착륙', y: ROOF_Y },
      { floor: 2, label: '🚁 상공 이륙', y: SKY_Y }
    ]
  }
];

export function stampEmergencyBuildings(store) {
  let count = 0;
  const set = (x, y, z, id, facing = undefined) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'EmergencySystem');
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
    store.signs[`${x},${y},${z}`] = { x, y, z, text, author: 'System', fixed: true, facing };
  };

  // Helper: Enterable Police Patrol Car (5W × 3H × 6D) facing South (+Z)
  const buildPoliceCar = (ox, oy, oz) => {
    // 4 wheels at corners
    for (const dx of [0, 4]) for (const dz of [1, 4]) set(ox + dx, oy, oz + dz, 'obsidian');
    // Lower chassis & front hood/trunk (white + blue police stripe)
    fill(ox + 1, oy, oz, ox + 3, oy, oz + 5, 'wool_white');
    set(ox + 1, oy, oz + 5, 'lamp'); // Headlights!
    set(ox + 3, oy, oz + 5, 'lamp');
    set(ox + 2, oy, oz + 5, 'stone');
    set(ox + 1, oy, oz, 'wool_red'); // Taillights
    set(ox + 3, oy, oz, 'wool_red');
    // Mid body (Y+1): openable side doors + windshield + interior seats!
    fill(ox, oy + 1, oz + 1, ox, oy + 1, oz + 4, 'wool_blue');
    fill(ox + 4, oy + 1, oz + 1, ox + 4, oy + 1, oz + 4, 'wool_blue');
    // Openable doors on both sides (dz=2, 3) so players walk right in & sit!
    set(ox, oy + 1, oz + 2, 'door_glass_closed', 3);
    set(ox, oy + 2, oz + 2, 'door_glass_closed', 3);
    set(ox + 4, oy + 1, oz + 2, 'door_glass_closed', 1);
    set(ox + 4, oy + 2, oz + 2, 'door_glass_closed', 1);
    // Hood & Trunk top
    fill(ox + 1, oy + 1, oz + 5, ox + 3, oy + 1, oz + 5, 'wool_white');
    fill(ox + 1, oy + 1, oz, ox + 3, oy + 1, oz, 'wool_white');
    // Windshield & Rear window
    fill(ox + 1, oy + 1, oz + 4, ox + 3, oy + 2, oz + 4, 'glass');
    fill(ox + 1, oy + 1, oz + 1, ox + 3, oy + 2, oz + 1, 'glass');
    // Clear cabin interior & place 2 seats!
    fill(ox + 1, oy + 1, oz + 2, ox + 3, oy + 2, oz + 3, null);
    set(ox + 1, oy + 1, oz + 3, 'furn_office_chair', 2); // Driver seat
    set(ox + 3, oy + 1, oz + 3, 'furn_office_chair', 2); // Passenger seat
    set(ox + 2, oy + 1, oz + 2, 'furn_office_chair', 2); // Back seat
    // Roof & Red/Blue Lightbar!
    fill(ox + 1, oy + 3, oz + 1, ox + 3, oy + 3, oz + 4, 'wool_white');
    set(ox + 1, oy + 4, oz + 3, 'wool_red');
    set(ox + 2, oy + 4, oz + 3, 'lamp');
    set(ox + 3, oy + 4, oz + 3, 'wool_blue');
  };

  // Helper: Enterable Fire Truck (5W × 4H × 7D) facing South (+Z)
  const buildFireTruck = (ox, oy, oz) => {
    for (const dx of [0, 4]) for (const dz of [1, 5]) set(ox + dx, oy, oz + dz, 'obsidian');
    fill(ox + 1, oy, oz, ox + 3, oy, oz + 6, 'wool_red');
    set(ox + 1, oy, oz + 6, 'lamp'); // Headlights
    set(ox + 3, oy, oz + 6, 'lamp');
    set(ox + 2, oy, oz + 6, 'wool_white');
    // Rear hose & pump body (dz=0..2)
    fill(ox, oy + 1, oz, ox + 4, oy + 2, oz + 2, 'wool_red');
    fill(ox + 1, oy + 1, oz, ox + 3, oy + 1, oz, 'stone'); // Rear pump panel
    set(ox, oy + 1, oz + 1, 'wool_white');
    set(ox + 4, oy + 1, oz + 1, 'wool_white');
    // Cab interior (dz=3..5) with openable side doors + seats!
    fill(ox + 1, oy + 1, oz + 3, ox + 3, oy + 2, oz + 5, null);
    set(ox, oy + 1, oz + 4, 'door_glass_closed', 3);
    set(ox, oy + 2, oz + 4, 'door_glass_closed', 3);
    set(ox + 4, oy + 1, oz + 4, 'door_glass_closed', 1);
    set(ox + 4, oy + 2, oz + 4, 'door_glass_closed', 1);
    set(ox, oy + 1, oz + 5, 'wool_red'); set(ox, oy + 2, oz + 5, 'glass');
    set(ox + 4, oy + 1, oz + 5, 'wool_red'); set(ox + 4, oy + 2, oz + 5, 'glass');
    set(ox, oy + 1, oz + 3, 'wool_red'); set(ox, oy + 2, oz + 3, 'wool_red');
    set(ox + 4, oy + 1, oz + 3, 'wool_red'); set(ox + 4, oy + 2, oz + 3, 'wool_red');
    // Front windshield
    fill(ox + 1, oy + 1, oz + 6, ox + 3, oy + 1, oz + 6, 'wool_red');
    fill(ox + 1, oy + 2, oz + 6, ox + 3, oy + 2, oz + 6, 'glass');
    // Seats inside cab
    set(ox + 1, oy + 1, oz + 5, 'furn_office_chair', 2);
    set(ox + 3, oy + 1, oz + 5, 'furn_office_chair', 2);
    set(ox + 2, oy + 1, oz + 3, 'furn_office_chair', 2);
    // Roof + Ladder Rack + Red Emergency Lightbar!
    fill(ox, oy + 3, oz, ox + 4, oy + 3, oz + 6, 'wool_red');
    fill(ox + 2, oy + 4, oz, ox + 2, oy + 4, oz + 4, 'wool_yellow'); // Ladder!
    set(ox + 1, oy + 4, oz + 5, 'wool_red');
    set(ox + 2, oy + 4, oz + 5, 'lamp');
    set(ox + 3, oy + 4, oz + 5, 'wool_red');
  };

  // Helper: Enterable 119 Ambulance (5W × 3H × 7D) facing South (+Z)
  const buildAmbulance = (ox, oy, oz) => {
    for (const dx of [0, 4]) for (const dz of [1, 5]) set(ox + dx, oy, oz + dz, 'obsidian');
    fill(ox + 1, oy, oz, ox + 3, oy, oz + 6, 'wool_white');
    set(ox + 1, oy, oz + 6, 'lamp');
    set(ox + 3, oy, oz + 6, 'lamp');
    // White box body with red 119 stripe & side/rear enterable doors!
    fill(ox, oy + 1, oz, ox + 4, oy + 2, oz + 6, 'wool_white');
    fill(ox + 1, oy + 1, oz + 1, ox + 3, oy + 2, oz + 5, null); // Spacious hollow interior!
    // Red 119 stripe on sides
    for (const dz of [1, 2, 3, 5]) {
      set(ox, oy + 1, oz + dz, 'wool_red');
      set(ox + 4, oy + 1, oz + dz, 'wool_red');
    }
    // Openable cab side doors (dz=4) + rear patient entrance door (dx=2, dz=0)!
    set(ox, oy + 1, oz + 4, 'door_glass_closed', 3);
    set(ox, oy + 2, oz + 4, 'door_glass_closed', 3);
    set(ox + 4, oy + 1, oz + 4, 'door_glass_closed', 1);
    set(ox + 4, oy + 2, oz + 4, 'door_glass_closed', 1);
    set(ox + 2, oy + 1, oz, 'door_glass_closed', 0);
    set(ox + 2, oy + 2, oz, 'door_glass_closed', 0);
    // Front windshield
    fill(ox + 1, oy + 2, oz + 6, ox + 3, oy + 2, oz + 6, 'glass');
    // Interior driver seat + medic seat + patient stretcher!
    set(ox + 1, oy + 1, oz + 5, 'furn_office_chair', 2);
    set(ox + 3, oy + 1, oz + 5, 'furn_office_chair', 2);
    set(ox + 1, oy + 1, oz + 2, 'furn_sofa', 1); // Patient bed/stretcher
    set(ox + 3, oy + 1, oz + 2, 'furn_office_chair', 3); // Medic seat
    // Roof + Red/Blue Siren Bar
    fill(ox, oy + 3, oz, ox + 4, oy + 3, oz + 6, 'wool_white');
    set(ox + 1, oy + 4, oz + 5, 'wool_red');
    set(ox + 2, oy + 4, oz + 5, 'lamp');
    set(ox + 3, oy + 4, oz + 5, 'wool_blue');
  };

  // Helper: Generic 3-Story Civic Station Shell + Offices + Waiting Room + Rooftop Helipad
  const buildStation = ({ origin, width, depth, accentBlock, title, shortTitle, garageWidth, heliCenterDx }) => {
    const ox = origin.x, oy = origin.y, oz = origin.z;
    const W = width, D = depth;
    const FLOOR_H = 5;

    // 0. Level foundation & front driveway apron (Z = oz-2 .. oz+D+6)
    fill(ox - 2, oy - 6, oz - 2, ox + W + 1, oy, oz + D + 6, 'stone');
    fill(ox - 2, oy + 1, oz - 2, ox + W + 1, oy + 20, oz + D + 6, null);
    // Paved driveway & sidewalk in front of garage and entrance
    for (let x = ox - 1; x <= ox + W; x++) {
      for (let z = oz + D; z <= oz + D + 5; z++) {
        set(x, oy, z, (x + z) % 2 === 0 ? 'cobble' : 'stone');
      }
    }

    // 1. Build 3 Floors (f = 0 -> 1F, f = 1 -> 2F, f = 2 -> 3F) + Roof Slab at oy + 15 (Y=53)
    for (let f = 0; f < 3; f++) {
      const fy = oy + f * FLOOR_H;
      const cy = fy + FLOOR_H;
      // Floor slab
      fill(ox, fy, oz, ox + W - 1, fy, oz + D - 1, f === 0 ? 'stone' : 'wool_white');
      // Outer walls (modern white stone + accent stripe + large glass windows)
      for (let y = fy + 1; y < cy; y++) {
        for (let dx = 0; dx < W; dx++) {
          const isCorner = dx === 0 || dx === W - 1;
          const isAccentY = y === cy - 1;
          const wallBlk = isAccentY ? accentBlock : (isCorner ? 'stone' : ((y === fy + 2 || y === fy + 3) && dx % 4 !== 0 ? 'glass' : 'wool_white'));
          set(ox + dx, y, oz, wallBlk);           // North wall
          set(ox + dx, y, oz + D - 1, wallBlk);   // South facade
        }
        for (let dz = 1; dz < D - 1; dz++) {
          const isAccentY = y === cy - 1;
          const wallBlk = isAccentY ? accentBlock : ((y === fy + 2 || y === fy + 3) && dz % 4 !== 0 ? 'glass' : 'wool_white');
          set(ox, y, oz + dz, wallBlk);           // West wall
          set(ox + W - 1, y, oz + dz, wallBlk);   // East wall
        }
      }
      // Ceiling lights
      for (let dx = 3; dx < W - 3; dx += 5) {
        for (let dz = 4; dz < D - 3; dz += 6) {
          set(ox + dx, cy - 1, oz + dz, 'lamp');
        }
      }
    }

    // Roof slab (Y = 53) + Safety glass parapet
    const roofY = oy + 3 * FLOOR_H; // 53
    fill(ox, roofY, oz, ox + W - 1, roofY, oz + D - 1, 'stone');
    for (let dx = 0; dx < W; dx++) {
      set(ox + dx, roofY + 1, oz, 'glass');
      set(ox + dx, roofY + 1, oz + D - 1, 'glass');
    }
    for (let dz = 1; dz < D - 1; dz++) {
      set(ox, roofY + 1, oz + dz, 'glass');
      set(ox + W - 1, roofY + 1, oz + dz, 'glass');
    }

    // 2. Interior Stairwell on East Side (dx = W-4..W-3, dz = 3..7) connecting 1F -> 2F -> 3F -> Roof!
    // Strict opening ONLY over exact stair footprint (stX..stX+1, oz+3..oz+7) + solid landing at oz+2 + glass side railings!
    const stX = ox + W - 4;
    for (let f = 0; f < 3; f++) {
      const fy = oy + f * FLOOR_H;
      const nextY = fy + FLOOR_H;
      // Cut stairwell opening STRICTLY over stX..stX+1, oz+3..oz+7 (NEVER stX-1 or oz+2!)
      fill(stX, nextY, oz + 3, stX + 1, nextY, oz + 7, null);
      // Solid landing floor at oz+2 & oz+8
      fill(stX - 1, nextY, oz + 2, stX + 1, nextY, oz + 2, f === 2 ? 'stone' : 'wool_white');
      // 5 steps climbing North (-Z) from dz=7 (fy+1) to dz=3 (fy+5 = next floor!)
      for (let s = 0; s < FLOOR_H; s++) {
        const sz = oz + 7 - s;
        const sy = fy + 1 + s;
        if (sy - 1 > fy) {
          fill(stX, fy + 1, sz, stX + 1, sy - 1, sz, 'stone');
        }
        set(stX, sy, sz, 'stairs_stone', 0);
        set(stX + 1, sy, sz, 'stairs_stone', 0);
        for (let hy = sy + 1; hy <= sy + 3; hy++) {
          set(stX, hy, sz, null);
          set(stX + 1, hy, sz, null);
        }
      }
      // Glass safety railings on next floor along West edge (stX-1, oz+3..oz+7) only!
      // Keep South edge (oz+8) OPEN so players can walk straight onto the next flight of stairs!
      if (f < 2) {
        for (let dz = 3; dz <= 7; dz++) set(stX - 1, nextY + 1, oz + dz, 'glass');
        set(stX, nextY + 1, oz + 8, null);
        set(stX + 1, nextY + 1, oz + 8, null);
      }
    }
    // Rooftop stair kiosk glass enclosure with clean West exit doorway at the top landing (stX-1, oz+2)
    fill(stX - 1, roofY + 1, oz + 1, stX + 2, roofY + 3, oz + 8, 'glass');
    fill(stX, roofY + 1, oz + 2, stX + 1, roofY + 2, oz + 7, null);
    // Open doorway on West side of top landing (stX-1, oz+2) facing the helipad!
    set(stX - 1, roofY + 1, oz + 2, null);
    set(stX - 1, roofY + 2, oz + 2, null);
    set(stX - 1, roofY + 1, oz + 1, 'glass');
    set(stX - 1, roofY + 2, oz + 1, 'glass');

    // 3. 1F Garage (Left: dx = 1..garageWidth) & 1F Lobby/Waiting Room (Right: dx = garageWidth+2..W-2)
    // Open wide garage front (South wall Z = oz+D-1) & dark asphalt garage floor
    fill(ox + 1, oy, oz + 1, ox + garageWidth, oy, oz + D - 1, 'cobble');
    fill(ox + 2, oy + 1, oz + D - 1, ox + garageWidth - 1, oy + 3, oz + D - 1, null);
    // Divider wall between Garage and 1F Lobby with connecting glass door
    for (let dz = 1; dz < D - 1; dz++) {
      for (let y = oy + 1; y <= oy + 4; y++) {
        set(ox + garageWidth + 1, y, oz + dz, 'wool_white');
      }
    }
    set(ox + garageWidth + 1, oy + 1, oz + 10, 'door_glass_closed', 1);
    set(ox + garageWidth + 1, oy + 2, oz + 10, 'door_glass_closed', 1);

    // 1F Lobby Main Entrance (South facade)
    const entX = ox + garageWidth + 4;
    set(entX, oy + 1, oz + D - 1, 'door_glass_closed', 2);
    set(entX, oy + 2, oz + D - 1, 'door_glass_closed', 2);
    set(entX + 1, oy + 1, oz + D - 1, 'door_glass_closed', 2);
    set(entX + 1, oy + 2, oz + D - 1, 'door_glass_closed', 2);
    addSign(entX, oy + 3, oz + D, `${title}\n1층 차고지·민원대기실\n2~3층 사무실 · 옥상 헬기장`, 2);

    // 1F Waiting Room Furniture (Reception desk, sofas, TV, plants)
    set(entX, oy + 1, oz + 11, 'furn_office_desk', 2);
    set(entX + 1, oy + 1, oz + 11, 'furn_office_desk', 2);
    set(entX, oy + 1, oz + 10, 'furn_office_chair', 2);
    set(entX + 3, oy + 1, oz + 14, 'furn_sofa', 3);
    set(entX + 3, oy + 1, oz + 15, 'furn_sofa', 3);
    set(entX + 3, oy + 1, oz + 16, 'furn_potted_plant', 0);
    set(entX - 1, oy + 2, oz + 14, 'furn_tv_screen', 1);

    // 4. 2F Offices (Y = oy + 5 = 43) — Desks, Chairs, Partitions, Cabinets
    const y2 = oy + FLOOR_H;
    for (let gx = ox + 3; gx <= ox + W - 9; gx += 4) {
      for (const gz of [oz + 5, oz + 12]) {
        set(gx, y2 + 1, gz, 'furn_office_desk', 2);
        set(gx + 1, y2 + 1, gz, 'furn_office_desk', 2);
        set(gx, y2 + 1, gz - 1, 'furn_office_chair', 2);
        set(gx + 1, y2 + 1, gz - 1, 'furn_office_chair', 2);
        set(gx, y2 + 1, gz + 1, 'furn_partition', 2);
      }
    }
    set(ox + 2, y2 + 1, oz + 2, 'furn_cabinet', 2);
    set(ox + 4, y2 + 1, oz + 2, 'furn_cabinet', 2);
    set(ox + 6, y2 + 1, oz + 2, 'furn_potted_plant', 0);
    addSign(stX - 2, y2 + 2, oz + 9, `📋 ${shortTitle} 2층 사무실\n업무 공간 · 민원 처리`, 2);

    // 5. 3F Command / Standby Waiting Lounge (Y = oy + 10 = 48)
    const y3 = oy + 2 * FLOOR_H;
    // Conference / Briefing table + chairs
    for (let dx = 4; dx <= 8; dx++) set(ox + dx, y3 + 1, oz + 6, 'furn_white_table', 2);
    for (let dx = 4; dx <= 8; dx += 2) {
      set(ox + dx, y3 + 1, oz + 5, 'furn_office_chair', 2);
      set(ox + dx, y3 + 1, oz + 7, 'furn_office_chair', 0);
    }
    // Standby Lounge Sofas + TV Screen
    for (let dx = 4; dx <= 8; dx += 2) set(ox + dx, y3 + 1, oz + 14, 'furn_sofa', 0);
    set(ox + 6, y3 + 2, oz + 11, 'furn_tv_screen', 2);
    set(ox + 2, y3 + 1, oz + 14, 'furn_potted_plant', 0);
    addSign(stX - 2, y3 + 2, oz + 9, `🛋️ ${shortTitle} 3층 대기실·상황실\n▲ 위층: 옥상 헬리콥터 착륙장`, 2);

    // 6. Rooftop Helipad (Y = 53) centered at (ox + heliCenterDx, oz + 9)
    const hx = ox + heliCenterDx;
    const hz = oz + 9;
    // Yellow perimeter box (7×7)
    for (let dx = -3; dx <= 3; dx++) {
      set(hx + dx, roofY, hz - 3, 'wool_yellow');
      set(hx + dx, roofY, hz + 3, 'wool_yellow');
    }
    for (let dz = -3; dz <= 3; dz++) {
      set(hx - 3, roofY, hz + dz, 'wool_yellow');
      set(hx + 3, roofY, hz + dz, 'wool_yellow');
    }
    // Bold white 'H' inside the helipad
    for (let dz = -2; dz <= 2; dz++) {
      set(hx - 1, roofY, hz + dz, 'wool_white');
      set(hx + 1, roofY, hz + dz, 'wool_white');
    }
    set(hx, roofY, hz, 'wool_white');
    // Corner helipad beacon lamps
    for (const [cx, cz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
      set(hx + cx, roofY + 1, hz + cz, 'lamp');
    }
  };

  // =========================================================================
  // 1. STAMP 3-STORY POLICE STATION + 2 ENTERABLE PATROL CARS
  // =========================================================================
  buildStation({
    origin: POLICE_ORIGIN,
    width: 28,
    depth: 20,
    accentBlock: 'wool_blue',
    title: '🚓 행복경찰서 (POLICE)',
    shortTitle: '경찰서',
    garageWidth: 14,
    heliCenterDx: 11
  });
  // 2 Enterable Patrol Cars in Police Garage (X = 108..112 & 114..118, Y = 39, Z = 100..105)
  buildPoliceCar(POLICE_ORIGIN.x + 2, POLICE_ORIGIN.y + 1, POLICE_ORIGIN.z + 8);
  buildPoliceCar(POLICE_ORIGIN.x + 8, POLICE_ORIGIN.y + 1, POLICE_ORIGIN.z + 8);
  addSign(POLICE_ORIGIN.x + 7, POLICE_ORIGIN.y + 4, POLICE_ORIGIN.z + 20, '🚓 경찰차 차고지 (2대)\n차 문을 우클릭해 열고 탑승 체험!', 2);

  // Police Station 2F West Wing: Holding Cells / Jail (유치장 1호실 & 2호실, X = ox+1..ox+11, Z = oz+1..oz+9, Y = 43..47)
  {
    const px = POLICE_ORIGIN.x;
    const py2 = POLICE_ORIGIN.y + 5; // 43 (2F floor slab)
    const pz = POLICE_ORIGIN.z;
    // Clear existing office desks in West wing and lay dark stone cell floor
    fill(px + 1, py2 + 1, pz + 1, px + 12, py2 + 4, pz + 11, null);
    fill(px + 1, py2, pz + 1, px + 11, py2, pz + 8, 'cobble');
    // Thick stone back/side/divider walls for Cell #1 (dx=1..5) and Cell #2 (dx=7..11)
    for (let y = py2 + 1; y <= py2 + 4; y++) {
      for (let dz = 1; dz <= 8; dz++) {
        set(px + 6, y, pz + dz, 'stone');   // Divider wall between Cell #1 & Cell #2
        set(px + 11, y, pz + dz, 'stone');  // East enclosing wall of Jail
      }
      // Front prison bar wall at Z = pz + 8 (alternating obsidian iron bars + glass + iron doors!)
      for (let dx = 1; dx <= 10; dx++) {
        if (dx === 6) continue;
        const isDoor = (dx === 3 || dx === 8);
        if (isDoor && y <= py2 + 2) {
          set(px + dx, y, pz + 8, 'door_iron_closed', 2);
        } else if (y === py2 + 4) {
          set(px + dx, y, pz + 8, 'stone');
        } else {
          // Vertical iron bar pattern (obsidian pillar / fence / glass)
          set(px + dx, y, pz + 8, dx % 2 === 1 ? 'fence' : 'glass');
        }
      }
    }
    // Cell #1 interior (dx=1..5, dz=1..7): cot, toilet, lamp
    set(px + 2, py2 + 1, pz + 2, 'furn_sofa', 2);
    set(px + 4, py2 + 1, pz + 2, 'furn_toilet_closed', 2);
    set(px + 3, py2 + 4, pz + 4, 'lamp');
    // Cell #2 interior (dx=7..10, dz=1..7): cot, toilet, lamp
    set(px + 8, py2 + 1, pz + 2, 'furn_sofa', 2);
    set(px + 10, py2 + 1, pz + 2, 'furn_toilet_closed', 2);
    set(px + 8, py2 + 4, pz + 4, 'lamp');
    // Guard Desk & CCTV Monitor right outside the cells (Z = pz + 10..11)
    set(px + 5, py2 + 1, pz + 11, 'furn_office_desk', 0);
    set(px + 6, py2 + 1, pz + 11, 'furn_office_desk', 0);
    set(px + 5, py2 + 1, pz + 12, 'furn_office_chair', 0);
    set(px + 6, py2 + 2, pz + 11, 'furn_tv_screen', 2);
    addSign(px + 6, py2 + 3, pz + 9, '⛓️ 행복경찰서 유치장\n1호실 · 2호실 구치실\n(철창문 우클릭으로 개폐)', 2);
  }
  // Police Helipad Call Button & Sign
  set(POLICE_ORIGIN.x + 15, ROOF_Y + 1, POLICE_ORIGIN.z + 10, 'stone');
  set(POLICE_ORIGIN.x + 15, ROOF_Y + 2, POLICE_ORIGIN.z + 10, 'btn_blue', 1);
  addSign(POLICE_ORIGIN.x + 15, ROOF_Y + 3, POLICE_ORIGIN.z + 10, '🚁 경찰 헬리콥터 착륙장\n탑승 후 [2]상공 이륙 / [1]옥상 착륙\n(파란 버튼 우클릭 호출)', 1);

  // =========================================================================
  // 2. STAMP 3-STORY FIRE STATION + 2 FIRE TRUCKS + 1 AMBULANCE
  // =========================================================================
  buildStation({
    origin: FIRE_ORIGIN,
    width: 34,
    depth: 20,
    accentBlock: 'wool_red',
    title: '🚒 행복소방서 (119)',
    shortTitle: '소방서',
    garageWidth: 20,
    heliCenterDx: 14
  });
  // Fire Truck #1, Fire Truck #2, and 119 Ambulance in Fire Garage!
  buildFireTruck(FIRE_ORIGIN.x + 2,  FIRE_ORIGIN.y + 1, FIRE_ORIGIN.z + 7);
  buildFireTruck(FIRE_ORIGIN.x + 8,  FIRE_ORIGIN.y + 1, FIRE_ORIGIN.z + 7);
  buildAmbulance(FIRE_ORIGIN.x + 14, FIRE_ORIGIN.y + 1, FIRE_ORIGIN.z + 7);
  addSign(FIRE_ORIGIN.x + 10, FIRE_ORIGIN.y + 4, FIRE_ORIGIN.z + 20, '🚒 소방차 2대 · 🚑 구급차 1대 차고지\n차 문을 우클릭해 열고 탑승 체험!', 2);
  // Fire Helipad Call Button & Sign
  set(FIRE_ORIGIN.x + 18, ROOF_Y + 1, FIRE_ORIGIN.z + 10, 'stone');
  set(FIRE_ORIGIN.x + 18, ROOF_Y + 2, FIRE_ORIGIN.z + 10, 'btn_blue', 1);
  addSign(FIRE_ORIGIN.x + 18, ROOF_Y + 3, FIRE_ORIGIN.z + 10, '🚁 119 소방 헬리콥터 착륙장\n탑승 후 [2]상공 이륙 / [1]옥상 착륙\n(파란 버튼 우클릭 호출)', 1);

  return count;
}

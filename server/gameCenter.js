// Boxworld Arcade Game Center (게임센터) at (60, 36, 165) — 100% open untouched SE land!
// Contains 4 interactive Game-Start Levers (right-click to launch):
// 1. runner  : 🏃 코인 러너 (좌우 이동 + 점프(위) + 슬라이딩(아래) + 코인 먹기 & 생존 기록)
// 2. balloon : 🎈 풍선 팡팡 (6살 아이 맞춤: 올라오는 풍선 톡톡 터뜨리기)
// 3. mole    : 🐹 두더지 뿅망치 (6살 아이 맞춤: 느긋한 3x3 두더지 잡기)
// 4. fruit   : 🍎 하늘 과일 받기 (6살 아이 맞춤: 바구니로 떨어지는 과일 받기)

import fs from 'fs';
import path from 'path';

export const GAME_CENTER_ORIGIN = { x: 60, y: 36, z: 165 };
export const GAME_CENTER_BOUNDS = {
  minX: 43, maxX: 77,
  minY: 32, maxY: 50,
  minZ: 151, maxZ: 179
};

export const GAME_LEVERS = [
  { id: 'runner',  name: '🏃 코인 러너 (점프·슬라이딩)', x: 50, y: 38, z: 163 },
  { id: 'balloon', name: '🎈 풍선 팡팡 (6세 추천)',       x: 56, y: 38, z: 169 },
  { id: 'mole',    name: '🐹 두더지 뿅망치 (6세 추천)',    x: 64, y: 38, z: 169 },
  { id: 'fruit',   name: '🍎 하늘 과일 받기 (6세 추천)',  x: 70, y: 38, z: 163 }
];

export function findGameLeverAt(x, y, z) {
  return GAME_LEVERS.find(l => l.x === x && l.y === y && l.z === z) || null;
}

export function stampGameCenter(store) {
  const ox = GAME_CENTER_ORIGIN.x; // 60
  const oy = GAME_CENTER_ORIGIN.y; // 36
  const oz = GAME_CENTER_ORIGIN.z; // 165
  let placed = 0;

  const set = (x, y, z, id, facing = null) => {
    if (!store.inBounds(x, y, z)) return;
    store.setBlock(x, y, z, id, 'GameCenter');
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

  // 1. Solid Foundation Pad (X = 44..76, Z = 152..178, Y = 33..36) & Clear Air Above
  fill(ox - 16, oy - 3, oz - 13, ox + 16, oy, oz + 13, 'stone');
  fill(ox - 16, oy + 1, oz - 13, ox + 16, oy + 14, oz + 13, null);

  // Festive Arcade Carpet Interior (X = 46..74, Z = 155..175)
  for (let x = ox - 14; x <= ox + 14; x++) {
    for (let z = oz - 10; z <= oz + 10; z++) {
      set(x, oy, z, (x + z) % 2 === 0 ? 'wool_blue' : 'wool_white');
    }
  }

  // 2. Neon Arcade Hall Walls (X = 46..74, Z = 155..175, Y = 37..43)
  for (let y = oy + 1; y <= oy + 7; y++) {
    for (let x = ox - 14; x <= ox + 14; x++) {
      // Wide open glass front entrance on North (Z = 155, X = 57..63, Y = 37..40)
      if (!(Math.abs(x - ox) <= 3 && y <= oy + 4)) {
        const isWin = y >= oy + 2 && y <= oy + 5 && Math.abs(x - ox) > 4 && Math.abs(x - ox) < 12;
        set(x, y, oz - 10, isWin ? 'glass' : (y === oy + 7 ? 'wool_yellow' : 'wool_white'));
      }
      set(x, y, oz + 10, y === oy + 7 ? 'wool_yellow' : 'wool_white');
    }
    for (let z = oz - 10; z <= oz + 10; z++) {
      const isWin = y >= oy + 2 && y <= oy + 5 && Math.abs(z - oz) < 7;
      set(ox - 14, y, z, isWin ? 'glass' : (y === oy + 7 ? 'wool_red' : 'wool_white'));
      set(ox + 14, y, z, isWin ? 'glass' : (y === oy + 7 ? 'wool_blue' : 'wool_white'));
    }
  }

  // 3. Roof & Bright Arcade Ceiling Lights (Y = 44)
  fill(ox - 15, oy + 8, oz - 11, ox + 15, oy + 8, oz + 11, 'stone');
  fill(ox - 12, oy + 8, oz - 8, ox + 12, oy + 8, oz + 8, 'glass'); // skylight!
  for (const lx of [50, 56, 64, 70]) {
    for (const lz of [159, 165, 171]) {
      set(lx, oy + 7, lz, 'lamp');
    }
  }
  // Neon Entrance Signboard above front entrance (Z = 154)
  fill(ox - 5, oy + 6, oz - 11, ox + 5, oy + 7, oz - 11, 'wool_red');
  set(ox - 5, oy + 7, oz - 11, 'lamp');
  set(ox + 5, oy + 7, oz - 11, 'lamp');
  addSign(ox, oy + 5, oz - 11, '🕹️ BOXWORLD 게임센터\n4가지 미니게임 레버를 당겨보세요!\n(코인러너 · 풍선팡팡 · 두더지 · 과일받기)', 0);

  // 4. Build the 4 Colorful Arcade Booths + Real Game-Start Levers!
  const booths = [
    {
      lever: GAME_LEVERS[0], col: 'wool_red', facing: 1,
      signPos: [50, oy + 3, 163],
      signText: '🏃 1. 코인 러너\n좌우 이동 · 점프(↑) · 슬라이딩(↓)\n▼ 레버 우클릭으로 시작!'
    },
    {
      lever: GAME_LEVERS[1], col: 'wool_yellow', facing: 0,
      signPos: [56, oy + 3, 169],
      signText: '🎈 2. 풍선 팡팡 (6세 추천)\n둥실 풍선 톡톡 터뜨리기!\n▼ 레버 우클릭으로 시작!'
    },
    {
      lever: GAME_LEVERS[2], col: 'wool_blue', facing: 0,
      signPos: [64, oy + 3, 169],
      signText: '🐹 3. 두더지 뿅망치 (6세 추천)\n쏙쏙 두더지 클릭/터치!\n▼ 레버 우클릭으로 시작!'
    },
    {
      lever: GAME_LEVERS[3], col: 'wool_red', facing: 3,
      signPos: [70, oy + 3, 163],
      signText: '🍎 4. 하늘 과일 받기 (6세 추천)\n바구니로 과일·별사탕 받기!\n▼ 레버 우클릭으로 시작!'
    }
  ];

  for (const b of booths) {
    const { x, y, z } = b.lever;
    // Arcade cabinet pedestal directly beneath the lever (y-1 = 37)
    set(x, oy + 1, z, b.col);
    set(x, oy + 4, z, 'lamp');
    // Game-Start Lever at (x, 38, z)!
    set(x, y, z, 'lever_off', b.facing);
    addSign(b.signPos[0], b.signPos[1], b.signPos[2], b.signText, b.facing);
  }

  store.saveNow('world');
  store.saveNow('facings');
  store.saveNow('signs');
  return { placed };
}

// Persistent Top-5 Leaderboard per Mini-Game
export class MiniGameLeaderboard {
  constructor(dataDir) {
    this.file = path.join(dataDir, 'minigames.json');
    this.boards = { runner: [], balloon: [], mole: [], fruit: [] };
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.file)) {
        const d = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        for (const k of ['runner', 'balloon', 'mole', 'fruit']) {
          if (Array.isArray(d[k])) this.boards[k] = d[k].slice(0, 5);
        }
      }
    } catch {}
  }

  _save() {
    try {
      fs.writeFileSync(this.file, JSON.stringify(this.boards, null, 2));
    } catch {}
  }

  record(gameId, nickname, score, coins = 0, durationSec = 0) {
    if (!this.boards[gameId]) return this.boards.runner;
    const list = this.boards[gameId];
    const entry = {
      nickname: String(nickname || '플레이어').slice(0, 16),
      score: Math.max(0, Math.floor(Number(score) || 0)),
      coins: Math.max(0, Math.floor(Number(coins) || 0)),
      durationSec: Math.max(0, Math.floor(Number(durationSec) || 0)),
      at: new Date().toISOString().slice(0, 10)
    };
    list.push(entry);
    list.sort((a, b) => b.score - a.score || b.coins - a.coins);
    this.boards[gameId] = list.slice(0, 5);
    this._save();
    return this.boards[gameId];
  }

  getBoard(gameId) {
    return this.boards[gameId] || [];
  }
}

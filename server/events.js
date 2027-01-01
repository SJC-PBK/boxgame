// Kid-Friendly Boxworld Event Manager (5 Events):
// 1. 🎁 Lucky Sky Treasure Chests (auto every 15m or Admin trigger)
// 2. 🌙 Night Monster Hunting & 👑 Boss Puddingmon Star-Candy Points
// 3. 🚇 6-Landmark Seoul Stamp Tour
// 4. 🐬 Underwater Pearl Clams (paired with client-side Dolphin Swim Buff)
// 5. 🏗️ Admin-hosted 10-Minute Building Challenge

import { BLOCKS, WORLD_BOUNDS } from './blocks.js';

export const STAMP_CHECKPOINTS = [
  { id: 'st_subway',  name: '🚇 초원중앙역',      x: 110,  y: 38, z: -62 },
  { id: 'st_center',  name: '🏫 행복플러스센터',  x: -50,  y: 36, z: 92  },
  { id: 'st_fire',    name: '🚒 행복소방서',      x: 188,  y: 40, z: 113 },
  { id: 'st_lotte',   name: '🗼 롯데월드타워',    x: 0,    y: 37, z: 140 },
  { id: 'st_stadium', name: '🏟️ 서울월드컵경기장', x: -150, y: 37, z: 138 },
  { id: 'st_gwang',   name: '🏯 경복궁 광화문',   x: -140, y: 37, z: -66 }
];

const TREASURE_LOOT = [
  { item: 'furn_aquarium',    count: 1, label: '🐠 어항' },
  { item: 'coral_pink',       count: 4, label: '🪸 분홍 산호 ×4' },
  { item: 'coral_blue',       count: 4, label: '🪸 하늘 산호 ×4' },
  { item: 'furn_floor_lamp',  count: 2, label: '🛋️ 스탠드 조명 ×2' },
  { item: 'furn_flower_vase', count: 2, label: '💐 꽃병 ×2' },
  { item: 'furn_bookshelf',   count: 2, label: '📚 책장 ×2' },
  { item: 'apple',            count: 5, label: '🍎 사과 ×5' },
  { item: 'lamp',             count: 6, label: '💡 조명 ×6' }
];

export class EventManager {
  constructor(store) {
    this.store = store;
    this.treasures = new Map(); // id -> { id, x, y, z }
    this.pearls = new Map();    // id -> { id, x, y, z }
    this.nextId = 1;
    this.lastTreasureSpawnAt = 0;

    // Per-nickname session progress (stamps Set, stars, monsterKills)
    this.playerStats = new Map();

    // 10-Minute Building Challenge state
    this.challenge = {
      active: false,
      topic: '',
      endAt: 0,
      startedBy: ''
    };

    this._ensurePearls();
    this.spawnTreasureWave(4);
  }

  getStats(nickname) {
    const key = String(nickname || 'guest');
    let st = this.playerStats.get(key);
    if (!st) {
      st = { stars: 0, monsterKills: 0, stamps: new Set(), explorerTitle: false };
      this.playerStats.set(key, st);
    }
    return st;
  }

  serializePlayerStats(nickname) {
    const st = this.getStats(nickname);
    return {
      stars: st.stars,
      monsterKills: st.monsterKills,
      stamps: [...st.stamps],
      totalStamps: STAMP_CHECKPOINTS.length,
      explorerTitle: st.explorerTitle
    };
  }

  addStars(nickname, amount, isMonsterKill = false) {
    const st = this.getStats(nickname);
    st.stars += amount;
    if (isMonsterKill) st.monsterKills += 1;
    return this.serializePlayerStats(nickname);
  }

  _findOpenGround(maxRadius = 110) {
    for (let tries = 0; tries < 40; tries++) {
      const x = Math.floor((Math.random() - 0.5) * maxRadius * 2);
      const z = Math.floor((Math.random() - 0.5) * maxRadius * 2);
      if (Math.hypot(x, z) < 10) continue;
      if (!this.store.inBounds(x, 40, z)) continue;
      for (let y = 52; y >= 34; y--) {
        const below = this.store.getBlock(x, y - 1, z);
        const at = this.store.getBlock(x, y, z);
        if (below && BLOCKS[below]?.solid && below !== 'water' && !at) {
          return { x: x + 0.5, y, z: z + 0.5 };
        }
      }
    }
    return { x: 8.5, y: 37, z: 8.5 };
  }

  _findUnderwaterSeabed() {
    for (let tries = 0; tries < 60; tries++) {
      const x = Math.floor((Math.random() - 0.5) * 300);
      const z = Math.floor((Math.random() - 0.5) * 300);
      if (!this.store.inBounds(x, 33, z)) continue;
      if (this.store.getBlock(x, 33, z) !== 'water') continue;
      for (let y = 32; y >= 24; y--) {
        const cur = this.store.getBlock(x, y, z);
        const below = this.store.getBlock(x, y - 1, z);
        if (cur === 'water' && below && BLOCKS[below]?.solid && below !== 'water') {
          return { x: x + 0.5, y, z: z + 0.5 };
        }
      }
    }
    return null;
  }

  _ensurePearls() {
    while (this.pearls.size < 6) {
      const spot = this._findUnderwaterSeabed();
      if (!spot) break;
      const id = `p${this.nextId++}`;
      this.pearls.set(id, { id, x: spot.x, y: spot.y, z: spot.z });
    }
  }

  spawnTreasureWave(count = 4) {
    this.treasures.clear();
    this.lastTreasureSpawnAt = Date.now();
    for (let i = 0; i < count; i++) {
      const spot = this._findOpenGround(95);
      const id = `tr${this.nextId++}`;
      this.treasures.set(id, { id, x: spot.x, y: spot.y, z: spot.z });
    }
    return [...this.treasures.values()];
  }

  openTreasure(id, nickname) {
    const tr = this.treasures.get(id);
    if (!tr) return null;
    this.treasures.delete(id);
    const loot = TREASURE_LOOT[Math.floor(Math.random() * TREASURE_LOOT.length)];
    const stats = this.addStars(nickname, 3);
    return { tr, loot, starsAdded: 3, stats, remaining: this.treasures.size };
  }

  collectPearl(id, nickname) {
    const p = this.pearls.get(id);
    if (!p) return null;
    this.pearls.delete(id);
    const stats = this.addStars(nickname, 2);
    // Respawn a fresh pearl elsewhere in the sea
    const spot = this._findUnderwaterSeabed();
    if (spot) {
      const nid = `p${this.nextId++}`;
      this.pearls.set(nid, { id: nid, x: spot.x, y: spot.y, z: spot.z });
    }
    return { pearl: p, starsAdded: 2, stats };
  }

  collectStamp(stampId, nickname) {
    const cp = STAMP_CHECKPOINTS.find(c => c.id === stampId);
    if (!cp) return null;
    const st = this.getStats(nickname);
    if (st.stamps.has(stampId)) {
      return { already: true, cp, stats: this.serializePlayerStats(nickname) };
    }
    st.stamps.add(stampId);
    let completedNow = false;
    if (st.stamps.size >= STAMP_CHECKPOINTS.length && !st.explorerTitle) {
      st.explorerTitle = true;
      st.stars += 10;
      completedNow = true;
    } else {
      st.stars += 2;
    }
    return { already: false, completedNow, cp, stats: this.serializePlayerStats(nickname) };
  }

  startChallenge(topic, startedBy, durationSec = 600) {
    this.challenge = {
      active: true,
      topic: String(topic || '가장 멋진 우리 집 꾸미기').slice(0, 40),
      endAt: Date.now() + durationSec * 1000,
      startedBy
    };
    return this.challenge;
  }

  stopChallenge() {
    const wasActive = this.challenge.active;
    this.challenge = { active: false, topic: '', endAt: 0, startedBy: '' };
    return wasActive;
  }

  tick() {
    const now = Date.now();
    const events = [];
    // Auto-respawn treasure wave every 15 minutes
    if (this.treasures.size === 0 && now - this.lastTreasureSpawnAt >= 15 * 60 * 1000) {
      this.spawnTreasureWave(4);
      events.push({ kind: 'treasure_wave' });
    }
    // Auto-end 10-minute building challenge
    if (this.challenge.active && now >= this.challenge.endAt) {
      const topic = this.challenge.topic;
      this.stopChallenge();
      events.push({ kind: 'challenge_end', topic });
    }
    return events;
  }

  serializeWorldState() {
    return {
      treasures: [...this.treasures.values()],
      pearls: [...this.pearls.values()],
      stamps: STAMP_CHECKPOINTS,
      challenge: this.challenge.active
        ? { active: true, topic: this.challenge.topic, remainingMs: Math.max(0, this.challenge.endAt - Date.now()), startedBy: this.challenge.startedBy }
        : { active: false }
    };
  }
}

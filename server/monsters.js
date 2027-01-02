// Server-side Cute Night Monsters (per-player 2 monsters at night in Sandbox!)
// 1x 'weeder': wanders around the player planting playful weeds ('weed') to gently mischief building
// 1x 'chaser': slowly walks toward the player and attacks for 1 HP every 5 seconds
// Both take 5 hits (5 HP, 1 dmg/hit) to disappear and spawn with a fresh random cute design every time!
import { BLOCKS, WORLD_BOUNDS } from './blocks.js';
import { isInsideSubwayProtection } from './subwaySystem.js';

const BODY_SHAPES = ['cube', 'chubby', 'tall', 'slime'];
const ACCESSORIES = ['horns', 'ears', 'antenna', 'crown', 'sprout', 'bow'];
const EYE_STYLES = ['big', 'cyclops', 'wink', 'sleepy', 'star'];

const WEEDER_COLORS = ['#34d399', '#4ade80', '#2dd4bf', '#a3e635', '#6ee7b7', '#22c55e'];
const CHASER_COLORS = ['#a78bfa', '#f472b6', '#60a5fa', '#fb7185', '#c084fc', '#fb923c', '#38bdf8', '#fbbf24'];
const ACCENT_COLORS = ['#fef08a', '#fbcfe8', '#e0f2fe', '#fed7aa', '#d9f99d', '#f5d0fe', '#ffffff'];

const WEEDER_NAMES = ['🌿 풀풀몬', '🌱 쑥쑥몬', '🍀 새싹몬', '🪴 몽실몬', '🌾 콩콩몬'];
const CHASER_NAMES = ['👾 몽글몬', '🍡 쫀득몬', '👻 뽀짝몬', '🫧 푸딩몬', '🐾 통통몬', '🌙 달빛몬'];
const ZOMBIE_PALETTE = {
  green:  { skin: '#4ade80', shirt: '#0284c7', pants: '#312e81', name: '🧟 초록 좀비' },
  purple: { skin: '#c084fc', shirt: '#6d28d9', pants: '#1e1b4b', name: '🧟 보라 좀비' },
  blue:   { skin: '#38bdf8', shirt: '#0369a1', pants: '#0f172a', name: '🧟 아이스 좀비' },
  red:    { skin: '#f87171', shirt: '#991b1b', pants: '#1f2937', name: '🧟 레드 좀비' }
};
const ZOMBIE_KEYS = ['green', 'purple', 'blue', 'red'];

function resolveZombieTheme(colorKey) {
  const k = (colorKey === 'random' || !ZOMBIE_PALETTE[colorKey]) ? pick(ZOMBIE_KEYS) : colorKey;
  return { key: k, ...ZOMBIE_PALETTE[k] };
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function makeRandomDesign(role) {
  return {
    bodyShape: pick(BODY_SHAPES),
    bodyColor: pick(role === 'weeder' ? WEEDER_COLORS : CHASER_COLORS),
    accentColor: pick(ACCENT_COLORS),
    accessory: role === 'weeder' && Math.random() < 0.45 ? 'sprout' : pick(ACCESSORIES),
    eyeStyle: pick(EYE_STYLES),
    scale: Number((0.8 + Math.random() * 0.28).toFixed(2)),
    cheekColor: Math.random() < 0.5 ? '#fda4af' : '#f9a8d4'
  };
}

export class NightMonsterManager {
  constructor(store) {
    this.store = store;
    this.monsters = new Map();
    this.nextId = 1;
    // Per-(ownerId:role) cooldown timestamp so defeated monsters don't instantly pop back in
    this.respawnCooldowns = new Map();
  }

  _hasOpenSky(x, y, z) {
    const topY = Math.min(WORLD_BOUNDS.maxY, y + 18);
    for (let cy = y + 1; cy <= topY; cy++) {
      const b = this.store.getBlock(x, cy, z);
      if (b && BLOCKS[b]?.solid) return false;
    }
    return true;
  }

  _isNearBuilding(x, y, z) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dy = 0; dy <= 1; dy++) {
          const b = this.store.getBlock(x + dx, y + dy, z + dz);
          if (!b) continue;
          if (
            b.startsWith('door_') || b.startsWith('stairs_') || b.startsWith('slab_') ||
            b.startsWith('wool_') || b.startsWith('furn_') || b.startsWith('rail_') ||
            b.startsWith('psd_') || b.startsWith('subway_') || b.startsWith('escalator_') ||
            b === 'planks' || b === 'brick' || b === 'glass' || b === 'chest' || b === 'bed'
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  _findSurfaceNear(x, z, refY = 37) {
    const minY = Math.max(WORLD_BOUNDS.minY + 1, Math.floor(refY) - 8);
    const maxY = Math.min(WORLD_BOUNDS.maxY - 2, Math.floor(refY) + 8);
    let bestY = null;
    let bestDiff = Infinity;
    for (let y = maxY; y >= minY; y--) {
      const below = this.store.getBlock(x, y - 1, z);
      if (!below || !BLOCKS[below]?.solid || below === 'water') continue;
      const at = this.store.getBlock(x, y, z);
      const above = this.store.getBlock(x, y + 1, z);
      if ((at && (BLOCKS[at]?.solid || at.startsWith('door_') || at.startsWith('subway_gate_') || at.startsWith('psd_'))) ||
          (above && (BLOCKS[above]?.solid || above.startsWith('door_') || above.startsWith('psd_')))) continue;
      const diff = Math.abs(y - refY);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestY = y;
      }
    }
    return bestY;
  }

  _spawnForPlayer(player, role) {
    const px = player.x;
    const py = player.y;
    const pz = player.z;
    for (let tries = 0; tries < 18; tries++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 7 + Math.random() * 8; // 7..15 blocks radius around player
      const bx = Math.floor(px + Math.cos(angle) * dist);
      const bz = Math.floor(pz + Math.sin(angle) * dist);
      if (bx < WORLD_BOUNDS.minX + 4 || bx > WORLD_BOUNDS.maxX - 4 || bz < WORLD_BOUNDS.minZ + 4 || bz > WORLD_BOUNDS.maxZ - 4) continue;
      const sy = this._findSurfaceNear(bx, bz, py);
      if (sy === null) continue;
      const below = this.store.getBlock(bx, sy - 1, bz);
      if (below !== 'grass' && below !== 'dirt' && below !== 'sand') continue;
      if (!this._hasOpenSky(bx, sy, bz)) continue;

      const id = `m${this.nextId++}`;
      const design = makeRandomDesign(role);
      const isZombie = role === 'chaser' && this.store.config?.monsterSkin === 'zombie';
      const zTheme = isZombie ? resolveZombieTheme(this.store.config?.monsterZombieColor) : null;
      const monster = {
        id,
        ownerId: player.id,
        role, // 'weeder' | 'chaser' | 'boss'
        isBoss: false,
        skin: isZombie ? 'zombie' : 'cute',
        zombieTheme: zTheme,
        name: isZombie ? zTheme.name : pick(role === 'weeder' ? WEEDER_NAMES : CHASER_NAMES),
        design,
        x: bx + 0.5,
        y: sy,
        z: bz + 0.5,
        yaw: Math.random() * Math.PI * 2,
        hp: 5,
        maxHp: 5,
        speed: role === 'chaser' ? 1.45 : 1.35, // Slow & cute pace!
        moveTimer: 1 + Math.random() * 2.5,
        moving: true,
        weedTimer: 4 + Math.random() * 5,
        lastAttackAt: 0,
        hitAt: 0
      };
      this.monsters.set(id, monster);
      return monster;
    }
    return null;
  }

  spawnBossNear(player) {
    if (!player) return null;
    for (const m of this.monsters.values()) {
      if (m.isBoss) return m; // Keep at most 1 Boss Puddingmon active at once
    }
    for (let tries = 0; tries < 24; tries++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 8 + Math.random() * 6;
      const bx = Math.floor(player.x + Math.cos(angle) * dist);
      const bz = Math.floor(player.z + Math.sin(angle) * dist);
      if (!this.store.inBounds(bx, 40, bz)) continue;
      const sy = this._findSurfaceNear(bx, bz, player.y);
      if (sy === null) continue;
      const id = `mboss${this.nextId++}`;
      const boss = {
        id,
        ownerId: player.id,
        role: 'chaser',
        isBoss: true,
        name: '👑 보스 푸딩몬',
        design: {
          bodyShape: 'chubby',
          bodyColor: '#f472b6',
          accentColor: '#fef08a',
          accessory: 'crown',
          eyeStyle: 'big',
          scale: 1.65,
          cheekColor: '#fb7185'
        },
        x: bx + 0.5,
        y: sy,
        z: bz + 0.5,
        yaw: 0,
        hp: 10,
        maxHp: 10,
        speed: 1.25,
        moveTimer: 2,
        moving: true,
        weedTimer: 999,
        lastAttackAt: 0,
        hitAt: 0
      };
      this.monsters.set(id, boss);
      return boss;
    }
    return null;
  }

  clearAll() {
    const had = this.monsters.size > 0;
    this.monsters.clear();
    this.respawnCooldowns.clear();
    return had;
  }

  applySkinConfig() {
    const isZombie = this.store.config?.monsterSkin === 'zombie';
    const colKey = this.store.config?.monsterZombieColor || 'green';
    for (const m of this.monsters.values()) {
      if (m.role !== 'chaser' || m.isBoss) continue;
      if (isZombie) {
        const zt = resolveZombieTheme(colKey);
        m.skin = 'zombie';
        m.zombieTheme = zt;
        m.name = zt.name;
      } else {
        m.skin = 'cute';
        m.zombieTheme = null;
        m.name = pick(CHASER_NAMES);
      }
    }
  }

  serializeAll() {
    const out = [];
    for (const m of this.monsters.values()) {
      out.push({
        id: m.id,
        role: m.role,
        skin: m.skin || 'cute',
        zombieTheme: m.zombieTheme || null,
        name: m.name,
        design: m.design,
        x: Number(m.x.toFixed(2)),
        y: Number(m.y.toFixed(2)),
        z: Number(m.z.toFixed(2)),
        yaw: Number(m.yaw.toFixed(2)),
        hp: m.hp,
        maxHp: m.maxHp,
        hitAt: m.hitAt
      });
    }
    return out;
  }

  tick(dt, isNight, sandboxPlayers) {
    const now = Date.now();
    const weedChanges = [];
    const attacks = [];

    if (!isNight || sandboxPlayers.length === 0) {
      const changed = this.clearAll();
      return { changed, weedChanges, attacks };
    }

    const activePlayerMap = new Map();
    for (const p of sandboxPlayers) activePlayerMap.set(p.id, p);

    // 1. Remove monsters whose owner left or moved very far away (> 42 blocks)
    for (const [id, m] of this.monsters.entries()) {
      const owner = activePlayerMap.get(m.ownerId);
      if (!owner || Math.hypot(owner.x - m.x, owner.z - m.z) > 42) {
        this.monsters.delete(id);
      }
    }

    // 2. Ensure each player has 1 weeder + 1 chaser (respecting 25s post-defeat cooldown)
    for (const p of sandboxPlayers) {
      let hasWeeder = false;
      let hasChaser = false;
      for (const m of this.monsters.values()) {
        if (m.ownerId !== p.id) continue;
        if (m.role === 'weeder') hasWeeder = true;
        else if (m.role === 'chaser') hasChaser = true;
      }
      if (!hasWeeder && now >= (this.respawnCooldowns.get(`${p.id}:weeder`) || 0)) {
        this._spawnForPlayer(p, 'weeder');
      }
      if (!hasChaser && now >= (this.respawnCooldowns.get(`${p.id}:chaser`) || 0)) {
        this._spawnForPlayer(p, 'chaser');
      }
    }

    // 3. Simulate AI for every active monster
    for (const m of this.monsters.values()) {
      const owner = activePlayerMap.get(m.ownerId);
      if (!owner) continue;

      if (m.role === 'chaser') {
        // Slowly walk toward target player and attack (1 dmg every 5 seconds)
        const dx = owner.x - m.x;
        const dz = owner.z - m.z;
        const hDist = Math.hypot(dx, dz);
        const dy = Math.abs(owner.y - m.y);
        m.yaw = Math.atan2(-dx, -dz);

        if (hDist > 1.35) {
          const step = m.speed * dt;
          const nx = m.x + (dx / hDist) * step;
          const nz = m.z + (dz / hDist) * step;
          const sy = this._findSurfaceNear(Math.floor(nx), Math.floor(nz), m.y);
          if (sy !== null && Math.abs(sy - m.y) <= 1.2) {
            m.x = nx;
            m.z = nz;
            m.y = sy;
          }
        }

        if (hDist <= 1.9 && dy <= 1.8 && now - m.lastAttackAt >= 5000) {
          m.lastAttackAt = now;
          attacks.push({ player: owner, monster: m, damage: 1 });
        }
      } else {
        // 'weeder': wanders around the player & periodically plants a playful weed block
        m.moveTimer -= dt;
        if (m.moveTimer <= 0) {
          const distToOwner = Math.hypot(owner.x - m.x, owner.z - m.z);
          if (distToOwner > 16) {
            // Gently steer back near owner
            m.yaw = Math.atan2(-(owner.x - m.x), -(owner.z - m.z)) + (Math.random() - 0.5) * 0.7;
            m.moving = true;
          } else {
            m.moving = Math.random() < 0.75;
            m.yaw = Math.random() * Math.PI * 2;
          }
          m.moveTimer = m.moving ? (1.6 + Math.random() * 2.4) : (1.2 + Math.random() * 2.0);
        }

        if (m.moving) {
          const nx = m.x - Math.sin(m.yaw) * m.speed * dt;
          const nz = m.z - Math.cos(m.yaw) * m.speed * dt;
          const bx = Math.floor(nx);
          const bz = Math.floor(nz);
          if (bx > WORLD_BOUNDS.minX + 4 && bx < WORLD_BOUNDS.maxX - 4 && bz > WORLD_BOUNDS.minZ + 4 && bz < WORLD_BOUNDS.maxZ - 4) {
            const sy = this._findSurfaceNear(bx, bz, m.y);
            if (sy !== null && Math.abs(sy - m.y) <= 1.1) {
              m.x = nx;
              m.z = nz;
              m.y = sy;
            } else {
              m.yaw += Math.PI * 0.65;
            }
          } else {
            m.yaw += Math.PI;
          }
        }

        // Plant a weed block every 7..11s ONLY on outdoor natural grass/dirt away from buildings & doors!
        m.weedTimer -= dt;
        if (m.weedTimer <= 0) {
          m.weedTimer = 7 + Math.random() * 4;
          const wx = Math.floor(m.x);
          const wy = Math.floor(m.y);
          const wz = Math.floor(m.z);
          if (
            this.store.inBounds(wx, wy, wz) &&
            !this.store.getBlock(wx, wy, wz) &&
            !this.store.findProtectingRegion(wx, wy, wz) &&
            !isInsideSubwayProtection(wx, wy, wz)
          ) {
            const below = this.store.getBlock(wx, wy - 1, wz);
            if (
              (below === 'grass' || below === 'dirt') &&
              this._hasOpenSky(wx, wy, wz) &&
              !this._isNearBuilding(wx, wy, wz)
            ) {
              this.store.setBlock(wx, wy, wz, 'weed', 'Monster');
              weedChanges.push({ x: wx, y: wy, z: wz, block: 'weed' });
            }
          }
        }
      }
    }

    return { changed: this.monsters.size > 0, weedChanges, attacks };
  }

  hit(id, attackerX, attackerZ, damage = 1) {
    const m = this.monsters.get(id);
    if (!m) return null;
    const dmg = Math.max(1, Number(damage) || 1);
    m.hp -= dmg;
    m.hitAt = Date.now();

    // Cute knockback away from attacker
    const dx = m.x - attackerX;
    const dz = m.z - attackerZ;
    const len = Math.hypot(dx, dz) || 1;
    const nx = m.x + (dx / len) * 0.85;
    const nz = m.z + (dz / len) * 0.85;
    const sy = this._findSurfaceNear(Math.floor(nx), Math.floor(nz), m.y);
    if (sy !== null && Math.abs(sy - m.y) <= 1.2) {
      m.x = nx;
      m.z = nz;
      m.y = sy;
    }

    if (m.hp <= 0) {
      this.monsters.delete(id);
      if (!m.isBoss) this.respawnCooldowns.set(`${m.ownerId}:${m.role}`, Date.now() + 25_000);
      return { killed: true, isBoss: !!m.isBoss, name: m.name, role: m.role, x: m.x, y: m.y, z: m.z };
    }
    return { hit: true, name: m.name, hp: m.hp, maxHp: m.maxHp };
  }
}

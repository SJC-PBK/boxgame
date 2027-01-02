import * as THREE from '../vendor/three/three.module.min.js';

// Client-Side 10 Rideable 3D Theme Park Attractions (Zero Server CPU Load, Low-Spec MeshLambertMaterial!)
// Distance-culled (> 135 blocks away) so FPS elsewhere on the map is 100% unaffected.
const PARK_CENTER = { x: -170, y: 36, z: 10 };

export class ThemeParkManager {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.rides = [];
    this.raycaster = new THREE.Raycaster();
    this._t = 0;
    this._buildAll10Rides();
  }

  _m(color, basic = false) {
    return basic
      ? new THREE.MeshBasicMaterial({ color })
      : new THREE.MeshLambertMaterial({ color });
  }

  _box(w, h, d, mat, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  }

  _tagRide(obj, rideId) {
    obj.traverse((c) => { c.userData.rideId = rideId; });
  }

  _buildAll10Rides() {
    const y0 = 37.0;

    // -----------------------------------------------------------------------
    // 1. 🎢 드래곤 롤러코스터 (Sweeping 3D Loop at (-192, 37, -14))
    // -----------------------------------------------------------------------
    {
      const g = new THREE.Group();
      const trackPts = [];
      const N = 48;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const x = -192 + Math.cos(a) * 14.5;
        const z = -14 + Math.sin(a) * 10.5;
        // Big climb on one side, thrilling double-dip camelback hills on the other!
        const hill = Math.max(0, Math.sin(a) * 11.5) + Math.max(0, Math.sin(a * 2 + 0.5) * 4.2);
        const y = y0 + 0.8 + hill;
        trackPts.push(new THREE.Vector3(x, y, z));
      }
      const railMat = this._m('#ef4444');
      const tieMat  = this._m('#facc15');
      const postMat = this._m('#475569');
      for (let i = 0; i < N; i++) {
        const p0 = trackPts[i];
        const p1 = trackPts[(i + 1) % N];
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        const len = p0.distanceTo(p1);
        const seg = this._box(1.1, 0.22, len + 0.12, i % 2 === 0 ? railMat : tieMat, mid.x, mid.y, mid.z);
        seg.lookAt(p1);
        g.add(seg);
        if (i % 4 === 0 && p0.y > y0 + 1.2) {
          const h = p0.y - y0 + 0.5;
          g.add(this._box(0.32, h, 0.32, postMat, p0.x, y0 + h * 0.5 - 0.5, p0.z));
        }
      }
      // 3-Car Dragon Coaster Train
      const carCols = ['#ef4444', '#facc15', '#38bdf8'];
      const cars = [];
      for (let c = 0; c < 3; c++) {
        const car = new THREE.Group();
        car.add(this._box(1.3, 0.65, 1.9, this._m(carCols[c]), 0, 0.45, 0));
        car.add(this._box(1.1, 0.32, 1.4, this._m('#1e293b'), 0, 0.82, 0));
        if (c === 0) {
          // Cute Dragon Head on lead car!
          car.add(this._box(0.95, 0.55, 0.8, this._m('#22c55e'), 0, 0.85, 1.05));
          car.add(this._box(0.2, 0.2, 0.1, this._m('#fef08a', true), -0.32, 0.96, 1.45));
          car.add(this._box(0.2, 0.2, 0.1, this._m('#fef08a', true),  0.32, 0.96, 1.45));
        }
        g.add(car);
        cars.push(car);
      }
      this._tagRide(g, 'coaster');
      this.root.add(g);
      this.rides.push({
        id: 'coaster',
        name: '🎢 드래곤 롤러코스터',
        anchor: new THREE.Vector3(-192, y0, -14),
        boardDist: 16,
        update: (t) => {
          const baseIdx = (t * 4.2) % N;
          for (let c = 0; c < cars.length; c++) {
            const idx = ((baseIdx - c * 1.15) % N + N) % N;
            const i0 = Math.floor(idx);
            const i1 = (i0 + 1) % N;
            const f = idx - i0;
            const pos = trackPts[i0].clone().lerp(trackPts[i1], f);
            const next = trackPts[(i1 + 1) % N];
            cars[c].position.copy(pos);
            cars[c].lookAt(next);
          }
        },
        getSeatPose: () => {
          const c = cars[0];
          const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(c.quaternion).normalize();
          return {
            x: c.position.x,
            y: c.position.y + 0.85,
            z: c.position.z,
            yaw: Math.atan2(-fwd.x, -fwd.z),
            pitch: Math.asin(Math.max(-0.6, Math.min(0.6, fwd.y))) * 0.6,
            followYaw: true,
            followPitch: true
          };
        }
      });
    }

    // -----------------------------------------------------------------------
    // 2. ⛵ 바이킹 해적선 (Swinging Pirate Ship at (-162, 37, -18))
    // -----------------------------------------------------------------------
    {
      const cx = -162, cz = -18;
      const g = new THREE.Group();
      const frameMat = this._m('#475569');
      const woodMat  = this._m('#92400e');
      const trimMat  = this._m('#facc15');
      // A-Frame support legs
      for (const sx of [-2.4, 2.4]) {
        const l1 = this._box(0.45, 11.5, 0.45, frameMat, cx + sx, y0 + 5.2, cz - 2.2);
        l1.rotation.x = 0.22;
        const l2 = this._box(0.45, 11.5, 0.45, frameMat, cx + sx, y0 + 5.2, cz + 2.2);
        l2.rotation.x = -0.22;
        g.add(l1, l2);
      }
      g.add(this._box(5.6, 0.6, 0.6, trimMat, cx, y0 + 10.6, cz));
      // Swinging Pivot & Ship
      const pivot = new THREE.Group();
      pivot.position.set(cx, y0 + 10.6, cz);
      pivot.add(this._box(0.3, 8.6, 0.3, frameMat, -1.6, -4.3, 0));
      pivot.add(this._box(0.3, 8.6, 0.3, frameMat,  1.6, -4.3, 0));
      const hull = this._box(2.8, 1.4, 8.2, woodMat, 0, -8.6, 0);
      const bowF = this._box(2.2, 2.0, 1.8, trimMat, 0, -7.8, -4.3);
      const bowB = this._box(2.2, 2.0, 1.8, trimMat, 0, -7.8,  4.3);
      const mast = this._box(0.24, 3.8, 0.24, this._m('#f8fafc'), 0, -6.5, 0);
      const flag = this._box(0.1, 1.1, 1.6, this._m('#ef4444'), 0, -4.9, 0.8);
      pivot.add(hull, bowF, bowB, mast, flag);
      const seatAnchor = new THREE.Object3D();
      seatAnchor.position.set(0, -7.6, -2.5);
      pivot.add(seatAnchor);
      g.add(pivot);
      this._tagRide(g, 'viking');
      this.root.add(g);
      const wp = new THREE.Vector3();
      this.rides.push({
        id: 'viking',
        name: '⛵ 바이킹 해적선',
        anchor: new THREE.Vector3(cx, y0, cz),
        boardDist: 9,
        update: (t) => {
          pivot.rotation.x = Math.sin(t * 1.45) * 1.05; // Swings up to ±60°!
        },
        getSeatPose: () => {
          seatAnchor.getWorldPosition(wp);
          return {
            x: wp.x, y: wp.y, z: wp.z,
            yaw: 0,
            pitch: pivot.rotation.x * 0.42,
            followYaw: false,
            followPitch: true
          };
        }
      });
    }

    // -----------------------------------------------------------------------
    // 3. 🎡 대관람차 (Giant Ferris Wheel at (-142, 37, -16))
    // -----------------------------------------------------------------------
    {
      const cx = -142, cy = y0 + 11.5, cz = -16, R = 9.5;
      const g = new THREE.Group();
      const legMat = this._m('#cbd5e1');
      for (const sz of [-1.4, 1.4]) {
        const l1 = this._box(0.5, 13, 0.5, legMat, cx - 2.6, y0 + 5.8, cz + sz);
        l1.rotation.z = -0.22;
        const l2 = this._box(0.5, 13, 0.5, legMat, cx + 2.6, y0 + 5.8, cz + sz);
        l2.rotation.z = 0.22;
        g.add(l1, l2);
      }
      const wheel = new THREE.Group();
      wheel.position.set(cx, cy, cz);
      const gondolas = [];
      const gCols = ['#f43f5e', '#f59e0b', '#22c55e', '#38bdf8', '#a855f7', '#ec4899', '#eab308', '#06b6d4'];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spoke = this._box(0.24, R * 2, 0.24, this._m('#f8fafc'), 0, 0, 0);
        spoke.rotation.z = a;
        wheel.add(spoke);
        const gx = Math.cos(a) * R, gy = Math.sin(a) * R;
        // Rim segment
        const rim = this._box(0.32, 0.32, 2.2, this._m('#fde047', true), gx, gy, 0);
        wheel.add(rim);
        // Upright Gondola Cabin
        const cab = new THREE.Group();
        cab.position.set(gx, gy, 0);
        cab.add(this._box(1.5, 1.4, 1.7, this._m(gCols[i]), 0, -0.9, 0));
        cab.add(this._box(1.6, 0.2, 1.8, this._m('#ffffff'), 0, -0.1, 0));
        wheel.add(cab);
        gondolas.push(cab);
      }
      g.add(wheel);
      this._tagRide(g, 'ferris');
      this.root.add(g);
      const wp = new THREE.Vector3();
      this.rides.push({
        id: 'ferris',
        name: '🎡 대관람차',
        anchor: new THREE.Vector3(cx, y0, cz),
        boardDist: 10,
        update: (t) => {
          wheel.rotation.z = t * 0.26;
          for (const cab of gondolas) cab.rotation.z = -wheel.rotation.z; // Keep cabins upright!
        },
        getSeatPose: () => {
          gondolas[0].getWorldPosition(wp);
          return { x: wp.x, y: wp.y - 1.1, z: wp.z, yaw: Math.PI };
        }
      });
    }

    // -----------------------------------------------------------------------
    // 4. 🎠 회전목마 (Carousel at (-192, 37, 10))
    // -----------------------------------------------------------------------
    {
      const cx = -192, cz = 10;
      const g = new THREE.Group();
      const spin = new THREE.Group();
      spin.position.set(cx, y0, cz);
      spin.add(this._box(0.7, 5.2, 0.7, this._m('#facc15'), 0, 2.6, 0));
      // Striped canopy roof
      const roofCols = ['#f43f5e', '#ffffff'];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const seg = this._box(1.8, 0.5, 4.4, this._m(roofCols[i % 2]), Math.sin(a) * 2.1, 5.2, Math.cos(a) * 2.1);
        seg.rotation.y = a;
        spin.add(seg);
      }
      spin.add(this._box(1.4, 1.0, 1.4, this._m('#fde047', true), 0, 5.9, 0));
      const horses = [];
      const hCols = ['#f9a8d4', '#93c5fd', '#fde047', '#a7f3d0', '#ddd6fe', '#fed7aa'];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const hx = Math.cos(a) * 3.4, hz = Math.sin(a) * 3.4;
        spin.add(this._box(0.12, 5.0, 0.12, this._m('#fde047'), hx, 2.5, hz));
        const horse = new THREE.Group();
        horse.position.set(hx, 1.2, hz);
        horse.rotation.y = -a;
        horse.add(this._box(0.65, 0.65, 1.35, this._m(hCols[i]), 0, 0, 0));
        horse.add(this._box(0.45, 0.55, 0.55, this._m('#ffffff'), 0, 0.55, 0.55));
        spin.add(horse);
        horses.push(horse);
      }
      g.add(spin);
      this._tagRide(g, 'carousel');
      this.root.add(g);
      const wp = new THREE.Vector3();
      this.rides.push({
        id: 'carousel',
        name: '🎠 회전목마',
        anchor: new THREE.Vector3(cx, y0, cz),
        boardDist: 7.5,
        update: (t) => {
          spin.rotation.y = t * 0.72;
          for (let i = 0; i < horses.length; i++) {
            horses[i].position.y = 1.25 + Math.sin(t * 3.0 + i * 1.1) * 0.35;
          }
        },
        getSeatPose: () => {
          horses[0].getWorldPosition(wp);
          return { x: wp.x, y: wp.y + 0.55, z: wp.z, yaw: spin.rotation.y, followYaw: true };
        }
      });
    }

    // -----------------------------------------------------------------------
    // 5. 🚗 범퍼카 아레나 (4 Bouncing Bumper Cars at (-170, 37, 36))
    // -----------------------------------------------------------------------
    {
      const cx = -170, cz = 36;
      const g = new THREE.Group();
      const bCols = ['#ef4444', '#38bdf8', '#22c55e', '#facc15'];
      const cars = [];
      for (let i = 0; i < 4; i++) {
        const car = new THREE.Group();
        car.add(this._box(1.5, 0.36, 2.0, this._m('#1e293b'), 0, 0.2, 0)); // rubber bumper ring
        car.add(this._box(1.25, 0.55, 1.65, this._m(bCols[i]), 0, 0.58, 0));
        car.add(this._box(0.08, 2.4, 0.08, this._m('#cbd5e1'), 0, 1.8, -0.7)); // electric pole
        car.add(this._box(0.22, 0.22, 0.22, this._m('#fef08a', true), 0, 3.0, -0.7));
        g.add(car);
        cars.push(car);
      }
      this._tagRide(g, 'bumper');
      this.root.add(g);
      let driverActive = false;
      let px = cx, pz = cz, vx = 0, vz = 0, carYaw = 0, bumpCooldown = 0;
      const minX = cx - 7.8, maxX = cx + 7.8, minZ = cz - 6.8, maxZ = cz + 6.8;
      this.rides.push({
        id: 'bumper',
        name: '🚗 범퍼카 아레나',
        anchor: new THREE.Vector3(cx, y0, cz),
        boardDist: 10,
        setDriverActive: (active) => {
          driverActive = !!active;
          if (driverActive) {
            px = cars[0].position.x;
            pz = cars[0].position.z;
            carYaw = cars[0].rotation.y;
            vx = 0;
            vz = 0;
            bumpCooldown = 0;
          }
        },
        drive: (dt, throttle, steer) => {
          if (!driverActive) return { bumped: false };
          bumpCooldown = Math.max(0, bumpCooldown - dt);
          carYaw += steer * 2.55 * dt;
          const fx = Math.sin(carYaw);
          const fz = Math.cos(carYaw);
          const accel = throttle >= 0 ? throttle * 16.5 : throttle * 11.5;
          vx += fx * accel * dt;
          vz += fz * accel * dt;
          const drag = Math.pow(0.14, dt);
          vx *= drag;
          vz *= drag;
          const spd = Math.hypot(vx, vz);
          if (spd > 9.5) {
            vx = (vx / spd) * 9.5;
            vz = (vz / spd) * 9.5;
          }
          px += vx * dt;
          pz += vz * dt;

          let bumped = false;
          if (px < minX) { px = minX; vx = Math.max(Math.abs(vx) * 0.85, 3.2); bumped = true; }
          else if (px > maxX) { px = maxX; vx = -Math.max(Math.abs(vx) * 0.85, 3.2); bumped = true; }
          if (pz < minZ) { pz = minZ; vz = Math.max(Math.abs(vz) * 0.85, 3.2); bumped = true; }
          else if (pz > maxZ) { pz = maxZ; vz = -Math.max(Math.abs(vz) * 0.85, 3.2); bumped = true; }

          for (let i = 1; i < cars.length; i++) {
            const ox = cars[i].position.x;
            const oz = cars[i].position.z;
            const dx = px - ox;
            const dz = pz - oz;
            const dist = Math.hypot(dx, dz);
            if (dist < 1.95) {
              const nx = dist > 0.001 ? dx / dist : Math.sin(carYaw + Math.PI);
              const nz = dist > 0.001 ? dz / dist : Math.cos(carYaw + Math.PI);
              px = Math.max(minX, Math.min(maxX, ox + nx * 1.98));
              pz = Math.max(minZ, Math.min(maxZ, oz + nz * 1.98));
              const bounceSpd = Math.max(Math.hypot(vx, vz) * 0.9, 5.2);
              vx = nx * bounceSpd;
              vz = nz * bounceSpd;
              bumped = true;
            }
          }

          cars[0].position.set(px, y0, pz);
          cars[0].rotation.y = carYaw;

          if (bumped && bumpCooldown <= 0) {
            bumpCooldown = 0.22;
            return { bumped: true };
          }
          return { bumped: false };
        },
        update: (t) => {
          const startIdx = driverActive ? 1 : 0;
          for (let i = startIdx; i < cars.length; i++) {
            const p = t * (0.95 + i * 0.15) + i * 1.7;
            const nx = cx + Math.sin(p) * 6.2;
            const nz = cz + Math.cos(p * 1.35) * 5.2;
            const dx = Math.cos(p) * 6.2;
            const dz = -Math.sin(p * 1.35) * 5.2 * 1.35;
            cars[i].position.set(nx, y0, nz);
            cars[i].rotation.y = Math.atan2(dx, dz);
          }
        },
        getSeatPose: () => {
          const c = cars[0];
          return { x: c.position.x, y: c.position.y + 0.72, z: c.position.z, yaw: c.rotation.y + Math.PI, followYaw: true };
        }
      });
    }

    // -----------------------------------------------------------------------
    // 6. 🗼 자이로드롭 (Gyro Drop Thrill Tower at (-196, 37, 36))
    // -----------------------------------------------------------------------
    {
      const cx = -196, cz = 36;
      const g = new THREE.Group();
      g.add(this._box(2.2, 30, 2.2, this._m('#334155'), cx, y0 + 15, cz));
      g.add(this._box(3.4, 1.4, 3.4, this._m('#ef4444'), cx, y0 + 30.5, cz));
      g.add(this._box(1.6, 1.2, 1.6, this._m('#fde047', true), cx, y0 + 31.8, cz));
      const ring = new THREE.Group();
      ring.position.set(cx, y0 + 1, cz);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const seat = this._box(1.0, 0.9, 1.0, this._m(i % 2 === 0 ? '#38bdf8' : '#f472b6'), Math.cos(a) * 2.2, 0.5, Math.sin(a) * 2.2);
        ring.add(seat);
      }
      g.add(ring);
      this._tagRide(g, 'gyrodrop');
      this.root.add(g);
      this.rides.push({
        id: 'gyrodrop',
        name: '🗼 자이로드롭',
        anchor: new THREE.Vector3(cx, y0, cz),
        boardDist: 7.5,
        update: (t) => {
          // 14-second cycle: 0..8s slow rotating climb -> 8..10s suspense hold -> 10..11.2s FAST DROP -> 11.2..14s rest
          const cyc = t % 14;
          let h = 0.6;
          if (cyc < 8) {
            h = 0.6 + (cyc / 8) * 26.5;
            ring.rotation.y = cyc * 0.9;
          } else if (cyc < 10) {
            h = 27.1; // Suspense pause at the very top!
          } else if (cyc < 11.2) {
            const p = (cyc - 10) / 1.2;
            h = 27.1 * (1 - p * p) + 0.6; // Accelerating freefall!
          } else {
            h = 0.6;
          }
          ring.position.y = y0 + h;
        },
        getSeatPose: () => {
          const a = ring.rotation.y;
          return {
            x: cx + Math.cos(a) * 2.2,
            y: ring.position.y + 0.6,
            z: cz + Math.sin(a) * 2.2,
            yaw: -a - Math.PI / 2,
            followYaw: true
          };
        }
      });
    }

    // -----------------------------------------------------------------------
    // 7. ☕ 회전 찻잔 (Spinning Teacups at (-146, 37, 26))
    // -----------------------------------------------------------------------
    {
      const cx = -146, cz = 26;
      const g = new THREE.Group();
      const base = new THREE.Group();
      base.position.set(cx, y0, cz);
      base.add(this._box(1.4, 1.8, 1.4, this._m('#facc15'), 0, 0.9, 0));
      const cups = [];
      const cCols = ['#f472b6', '#38bdf8', '#a78bfa', '#4ade80'];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const cup = new THREE.Group();
        cup.position.set(Math.cos(a) * 3.3, 0.55, Math.sin(a) * 3.3);
        cup.add(this._box(1.7, 1.0, 1.7, this._m(cCols[i]), 0, 0, 0));
        cup.add(this._box(0.35, 0.55, 0.25, this._m('#ffffff'), 1.0, 0.1, 0)); // handle
        base.add(cup);
        cups.push(cup);
      }
      g.add(base);
      this._tagRide(g, 'teacups');
      this.root.add(g);
      const wp = new THREE.Vector3();
      let baseAngle = 0, cupAngle = 0, boost = 0;
      this.rides.push({
        id: 'teacups',
        name: '☕ 회전 찻잔',
        anchor: new THREE.Vector3(cx, y0, cz),
        boardDist: 7,
        boostSpin: () => {
          boost = Math.min(1, boost + 0.28);
          return boost;
        },
        getBoostLevel: () => boost,
        setDriverActive: (active) => {
          if (!active) boost = Math.min(boost, 0.3);
        },
        update: (t, dt = 0.016) => {
          boost = Math.max(0, boost - dt * 0.36);
          const mult = 1 + boost * 3.5;
          baseAngle += dt * 0.9 * mult;
          cupAngle -= dt * 2.4 * mult;
          base.rotation.y = baseAngle;
          for (const cup of cups) cup.rotation.y = cupAngle;
        },
        getSeatPose: () => {
          cups[0].getWorldPosition(wp);
          return { x: wp.x, y: wp.y + 0.45, z: wp.z, yaw: cups[0].rotation.y + base.rotation.y, followYaw: true };
        }
      });
    }

    // -----------------------------------------------------------------------
    // 8. 🎈 열기구 전망대 (Hot Air Balloon at (-142, 37, 42))
    // -----------------------------------------------------------------------
    {
      const cx = -142, cz = 42;
      const g = new THREE.Group();
      const bal = new THREE.Group();
      bal.position.set(cx, y0 + 0.5, cz);
      bal.add(this._box(2.0, 1.2, 2.0, this._m('#92400e'), 0, 0.6, 0)); // wicker basket
      for (const [rx, rz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
        bal.add(this._box(0.08, 2.4, 0.08, this._m('#cbd5e1'), rx, 2.3, rz));
      }
      // Colorful layered hot-air envelope
      bal.add(this._box(3.2, 1.6, 3.2, this._m('#ef4444'), 0, 4.2, 0));
      bal.add(this._box(4.4, 2.0, 4.4, this._m('#facc15'), 0, 5.9, 0));
      bal.add(this._box(4.2, 1.8, 4.2, this._m('#38bdf8'), 0, 7.6, 0));
      bal.add(this._box(2.8, 1.2, 2.8, this._m('#a855f7'), 0, 9.0, 0));
      g.add(bal);
      this._tagRide(g, 'balloon');
      this.root.add(g);
      this.rides.push({
        id: 'balloon',
        name: '🎈 열기구 전망대',
        anchor: new THREE.Vector3(cx, y0, cz),
        boardDist: 7,
        update: (t) => {
          const lift = (Math.sin(t * 0.42 - Math.PI / 2) * 0.5 + 0.5) * 23;
          bal.position.set(cx + Math.sin(t * 0.3) * 1.4, y0 + 0.4 + lift, cz + Math.cos(t * 0.25) * 1.4);
          bal.rotation.y = t * 0.2;
        },
        getSeatPose: () => ({
          x: bal.position.x,
          y: bal.position.y + 0.9,
          z: bal.position.z,
          yaw: bal.rotation.y
        })
      });
    }

    // -----------------------------------------------------------------------
    // 9. 🌊 후룸라이드 급류타기 (Log Flume Water Ride at (-205, 37, 10))
    // -----------------------------------------------------------------------
    {
      const cx = -205, cz = 10;
      const g = new THREE.Group();
      const flumePts = [];
      const FN = 32;
      for (let i = 0; i < FN; i++) {
        const a = (i / FN) * Math.PI * 2;
        const x = cx + Math.cos(a) * 3.8;
        const z = cz + Math.sin(a) * 7.2;
        const drop = Math.max(0, Math.sin(a) * 6.5);
        flumePts.push(new THREE.Vector3(x, y0 + 0.1 + drop, z));
      }
      const chMat = this._m('#0284c7');
      for (let i = 0; i < FN; i++) {
        const p0 = flumePts[i], p1 = flumePts[(i + 1) % FN];
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        const seg = this._box(1.5, 0.35, p0.distanceTo(p1) + 0.15, chMat, mid.x, mid.y, mid.z);
        seg.lookAt(p1);
        g.add(seg);
      }
      const boat = new THREE.Group();
      boat.add(this._box(1.15, 0.65, 2.2, this._m('#78350f'), 0, 0.45, 0));
      boat.add(this._box(0.95, 0.25, 1.8, this._m('#38bdf8', true), 0, 0.15, 0));
      g.add(boat);
      this._tagRide(g, 'flume');
      this.root.add(g);
      this.rides.push({
        id: 'flume',
        name: '🌊 후룸라이드 급류타기',
        anchor: new THREE.Vector3(cx, y0, cz),
        boardDist: 9,
        update: (t) => {
          const idx = (t * 3.4) % FN;
          const i0 = Math.floor(idx), i1 = (i0 + 1) % FN;
          boat.position.copy(flumePts[i0]).lerp(flumePts[i1], idx - i0);
          boat.lookAt(flumePts[(i1 + 1) % FN]);
        },
        getSeatPose: () => {
          const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(boat.quaternion).normalize();
          return {
            x: boat.position.x,
            y: boat.position.y + 0.72,
            z: boat.position.z,
            yaw: Math.atan2(-fwd.x, -fwd.z),
            pitch: Math.asin(Math.max(-0.55, Math.min(0.55, fwd.y))) * 0.55,
            followYaw: true,
            followPitch: true
          };
        }
      });
    }

    // -----------------------------------------------------------------------
    // 10. 🚀 스페이스 로켓 그네 (Wave Swinger at (-180, 37, 22))
    // -----------------------------------------------------------------------
    {
      const cx = -180, cz = 22;
      const g = new THREE.Group();
      g.add(this._box(1.4, 8.2, 1.4, this._m('#38bdf8'), cx, y0 + 4.1, cz));
      const top = new THREE.Group();
      top.position.set(cx, y0 + 8.4, cz);
      top.add(this._box(4.8, 0.8, 4.8, this._m('#a855f7'), 0, 0, 0));
      top.add(this._box(2.2, 1.2, 2.2, this._m('#fde047', true), 0, 0.9, 0));
      const swings = [];
      const sCols = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f472b6', '#fb923c'];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const arm = new THREE.Group();
        arm.rotation.y = a;
        const chain = this._box(0.08, 4.8, 0.08, this._m('#e2e8f0'), 2.1, -2.4, 0);
        chain.rotation.z = 0.36; // Swings flying outward!
        const chair = this._box(0.95, 0.75, 1.0, this._m(sCols[i]), 3.05, -4.6, 0);
        const seatRef = new THREE.Object3D();
        seatRef.position.set(3.05, -4.1, 0);
        arm.add(chain, chair, seatRef);
        top.add(arm);
        swings.push(seatRef);
      }
      g.add(top);
      this._tagRide(g, 'swing');
      this.root.add(g);
      const wp = new THREE.Vector3();
      this.rides.push({
        id: 'swing',
        name: '🚀 스페이스 로켓 그네',
        anchor: new THREE.Vector3(cx, y0, cz),
        boardDist: 7.5,
        update: (t) => {
          top.rotation.y = t * 1.45;
          top.rotation.x = Math.sin(t * 0.9) * 0.14; // Gentle wave tilt!
        },
        getSeatPose: () => {
          swings[0].getWorldPosition(wp);
          return { x: wp.x, y: wp.y, z: wp.z, yaw: top.rotation.y, followYaw: true };
        }
      });
    }
  }

  getNearestRide(playerPos, maxDist = 7.5) {
    if (!playerPos) return null;
    if (Math.hypot(playerPos.x - PARK_CENTER.x, playerPos.z - PARK_CENTER.z) > 80) return null;
    let best = null, bestD = Infinity;
    for (const r of this.rides) {
      const d = Math.hypot(playerPos.x - r.anchor.x, playerPos.z - r.anchor.z);
      const limit = Math.min(maxDist, r.boardDist || maxDist);
      if (d <= limit && d < bestD) { bestD = d; best = r; }
    }
    return best;
  }

  getRideById(id) {
    return this.rides.find(r => r.id === id) || null;
  }

  raycast(origin, direction, maxDist = 9.0) {
    if (!this.root.visible) return null;
    this.raycaster.set(origin, direction);
    this.raycaster.far = maxDist;
    const hits = this.raycaster.intersectObjects(this.root.children, true);
    if (hits.length === 0) return null;
    const rid = hits[0].object.userData.rideId;
    return rid ? this.getRideById(rid) : null;
  }

  update(dt, playerPos, isSandbox = true) {
    if (!isSandbox || !playerPos) {
      this.root.visible = false;
      return;
    }
    const dist = Math.hypot(playerPos.x - PARK_CENTER.x, playerPos.z - PARK_CENTER.z);
    this.root.visible = dist <= 140;
    if (!this.root.visible) return;
    this._t = performance.now() * 0.001;
    for (const r of this.rides) r.update(this._t, dt);
  }
}

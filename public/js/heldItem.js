import * as THREE from '../vendor/three/three.module.min.js';

// Build a crisp 3D held item mesh (used both for first-person hand & remote players!)
export function buildHeldItemMesh(itemId, catalog, textures) {
  const def = itemId ? catalog[itemId] : null;
  if (!def) return null;

  if (def.kind === 'tool') {
    const group = new THREE.Group();

    // Legendary 3D Crimson-Gold Sabo Sword (matches hotbar icon — both 1st-person & 3rd-person!)
    if (def.id === 'sabo_sword') {
      const goldMat   = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.65, roughness: 0.25 });
      const gripMat   = new THREE.MeshLambertMaterial({ color: '#450a0a' });
      const bladeMat  = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.45, metalness: 0.4, roughness: 0.2 });
      const edgeMat   = new THREE.MeshBasicMaterial({ color: '#ff6b81' });
      const fullerMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
      const gemMat    = new THREE.MeshBasicMaterial({ color: '#ef4444' });

      // Pommel + wrapped hilt
      const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.065, 0.085), goldMat);
      pommel.position.set(0, -0.04, 0);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.16, 0.052), gripMat);
      grip.position.set(0, 0.06, 0);
      const gripRing = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.025, 0.062), goldMat);
      gripRing.position.set(0, 0.06, 0);

      // Ornate winged golden crossguard + ruby center gem
      const guardMain = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.26), goldMat);
      guardMain.position.set(0, 0.16, 0);
      const wingF = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.085, 0.07), goldMat);
      wingF.position.set(0, 0.19, -0.14);
      wingF.rotation.x = -0.35;
      const wingB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.085, 0.07), goldMat);
      wingB.position.set(0, 0.19, 0.14);
      wingB.rotation.x = 0.35;
      const gem = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.045, 0.055), gemMat);
      gem.position.set(0, 0.16, 0);

      // Broad crimson blade + glowing gold fuller + bright razor edges + tapered tip!
      const bladeBase = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.44, 0.125), bladeMat);
      bladeBase.position.set(0, 0.40, 0);
      const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.44, 0.145), edgeMat);
      bladeEdge.position.set(0, 0.40, 0);
      const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.36, 0.032), fullerMat);
      fuller.position.set(0, 0.38, 0);
      const tipMid = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.09, 0.09), bladeMat);
      tipMid.position.set(0, 0.65, 0);
      const tipEnd = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.075, 0.048), edgeMat);
      tipEnd.position.set(0, 0.72, 0);

      group.add(pommel, grip, gripRing, guardMain, wingF, wingB, gem, bladeBase, bladeEdge, fuller, tipMid, tipEnd);
      group.rotation.set(-0.34, 0.14, 0.06);
      return group;
    }

    // Tiered 3D Sword (wood -> stone -> iron -> diamond)
    if (def.toolType === 'sword') {
      const gripMat  = new THREE.MeshLambertMaterial({ color: '#784820' });
      const bladeMat = new THREE.MeshLambertMaterial({ color: def.color || '#cbd5e1' });
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), gripMat);
      grip.position.set(0, 0.05, 0);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.22), gripMat);
      guard.position.set(0, 0.15, 0);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.42, 0.10), bladeMat);
      blade.position.set(0, 0.38, 0);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.09, 0.06), bladeMat);
      tip.position.set(0, 0.62, 0);
      group.add(grip, guard, blade, tip);
      group.rotation.set(-0.34, 0.14, 0.06);
      return group;
    }

    // Tiered 3D Bow (curved limbs + taut white bowstring + nocked arrow)
    if (def.toolType === 'bow') {
      const limbMat = new THREE.MeshLambertMaterial({ color: def.color || '#a16207' });
      const strMat  = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
      const tipMat  = new THREE.MeshLambertMaterial({ color: '#e2e8f0' });
      const center = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.06), limbMat);
      center.position.set(0, 0.24, -0.06);
      const topLimb = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.05), limbMat);
      topLimb.position.set(0, 0.40, 0.01);
      topLimb.rotation.x = 0.45;
      const botLimb = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.05), limbMat);
      botLimb.position.set(0, 0.08, 0.01);
      botLimb.rotation.x = -0.45;
      const string = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.46, 0.012), strMat);
      string.position.set(0, 0.24, 0.09);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.42), limbMat);
      shaft.position.set(0, 0.24, -0.06);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.06), tipMat);
      head.position.set(0, 0.24, -0.28);
      group.add(center, topLimb, botLimb, string, shaft, head);
      return group;
    }

    // Admin-Only 3D Sci-Fi Energy Gun
    if (def.toolType === 'gun') {
      const bodyMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });
      const trimMat = new THREE.MeshLambertMaterial({ color: '#475569' });
      const glowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.08), bodyMat);
      grip.position.set(0, 0.08, 0.06);
      grip.rotation.x = 0.22;
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.36), bodyMat);
      receiver.position.set(0, 0.20, -0.06);
      const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.22), trimMat);
      barrel.position.set(0, 0.21, -0.32);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.04, 0.22), glowMat);
      core.position.set(0, 0.21, -0.08);
      const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.04), glowMat);
      muzzle.position.set(0, 0.21, -0.43);
      group.add(grip, receiver, barrel, core, muzzle);
      return group;
    }

    const handleMat = new THREE.MeshLambertMaterial({ color: '#784820' });
    const headMat = new THREE.MeshLambertMaterial({ color: def.color || '#cbd5e1' });

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.055), handleMat);
    handle.position.set(0, 0.14, 0);
    group.add(handle);

    if (def.toolType === 'pickaxe') {
      // Wide arched Pickaxe head with sharp curved tips
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.08, 0.42), headMat);
      topBar.position.set(0, 0.37, 0);
      const tipF = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.08), headMat);
      tipF.position.set(0, 0.30, -0.21);
      tipF.rotation.x = 0.25;
      const tipB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.08), headMat);
      tipB.position.set(0, 0.30, 0.21);
      tipB.rotation.x = -0.25;
      group.add(topBar, tipF, tipB);
    } else if (def.toolType === 'axe') {
      // Wide heavy crescent Axe blade clearly facing forward
      const bladeMain = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.24, 0.22), headMat);
      bladeMain.position.set(0, 0.32, -0.11);
      const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.06), headMat);
      bladeEdge.position.set(0, 0.31, -0.22);
      const poll = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.10, 0.08), headMat);
      poll.position.set(0, 0.35, 0.05);
      group.add(bladeMain, bladeEdge, poll);
    } else if (def.toolType === 'shovel') {
      // Broad flat diamond-spade Shovel scoop at the top
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.08), headMat);
      collar.position.set(0, 0.36, 0);
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.045), headMat);
      scoop.position.set(0, 0.47, 0);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.04), headMat);
      tip.position.set(0, 0.59, 0);
      group.add(collar, scoop, tip);
    } else if (def.toolType === 'hoe') {
      // Distinct L-shaped hooked farming Hoe pointing forward only
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.26), headMat);
      bar.position.set(0, 0.37, -0.11);
      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.15, 0.065), headMat);
      hook.position.set(0, 0.28, -0.22);
      group.add(bar, hook);
    }
    group.rotation.set(-0.28, 0.12, 0.05);
    return group;
  }

  if (def.kind === 'block') {
    // 1. Real slim 3D Torch in hand (matches placed 0.16 x 0.72 x 0.16 proportion!)
    if (itemId === 'torch') {
      const g = new THREE.Group();
      const stick = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.28, 0.055),
        new THREE.MeshLambertMaterial({ color: '#8b5a2b' })
      );
      stick.position.set(0, 0.14, 0);
      const flame = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.085, 0.07),
        new THREE.MeshBasicMaterial({ color: '#fde047' })
      );
      flame.position.set(0, 0.30, 0);
      const ember = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.05, 0.085),
        new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.75 })
      );
      ember.position.set(0, 0.28, 0);
      g.add(stick, flame, ember);
      g.position.set(0, 0.02, -0.04);
      g.rotation.set(-0.22, 0.15, 0.08);
      return g;
    }

    // 2. Real 2-step 3D Stair mini-mesh in hand (matches placed stair!)
    if (itemId.startsWith('stairs_')) {
      const mats = textures.getBoxMaterials(itemId);
      if (mats) {
        const g = new THREE.Group();
        const low = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), mats);
        low.position.set(0, 0.06, 0);
        const hi = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.12), mats);
        hi.position.set(0, 0.18, -0.06);
        g.add(low, hi);
        g.position.set(0, 0.04, -0.04);
        g.rotation.set(0.15, 0.65, 0);
        return g;
      }
    }

    // 3. Real thin 3D Slab or Pressure Plate in hand (matches placed flat tile!)
    if (itemId.startsWith('slab_') || itemId === 'pressure_plate') {
      const mats = textures.getBoxMaterials(itemId);
      if (mats) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.26), mats);
        slab.position.set(0, 0.08, -0.04);
        slab.rotation.set(0.22, 0.65, 0);
        return slab;
      }
    }

    // 4. Real thin 3D Door panel in hand (matches placed 1x2 door!)
    if (itemId.startsWith('door_')) {
      const mats = textures.getBoxMaterials(itemId);
      if (mats) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.30, 0.045), mats);
        door.position.set(0, 0.15, -0.04);
        door.rotation.set(0.08, 0.55, 0);
        return door;
      }
    }

    // 5. Real compact 3D Button in hand (matches placed wall button!)
    if (itemId.startsWith('btn_')) {
      const mats = textures.getBoxMaterials(itemId);
      if (mats) {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.04), new THREE.MeshLambertMaterial({ color: '#334155' }));
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.04), mats);
        cap.position.set(0, 0, 0.035);
        g.add(base, cap);
        g.position.set(0, 0.12, -0.04);
        g.rotation.set(0.12, 0.45, 0);
        return g;
      }
    }

    // 6. Crisp silhouette sprites for furniture, rails, trains, signs, ladder, lever, bed, wire, fuse, sapling!
    if (
      itemId.startsWith('furn_') || itemId.startsWith('rail_') || itemId.startsWith('train_') ||
      itemId === 'sign' || itemId === 'sign_fixed' ||
      itemId === 'ladder' || itemId === 'lever_off' || itemId === 'lever_on' ||
      itemId === 'bed' || itemId === 'redstone_wire' || itemId === 'fuse' || itemId === 'sapling'
    ) {
      const customTex = textures.getItemTexture(itemId);
      if (customTex) {
        const mat = new THREE.MeshBasicMaterial({ map: customTex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide });
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.30), mat);
        plane.position.set(0, 0.16, -0.05);
        plane.rotation.y = Math.PI / 5;
        return plane;
      }
    }
    const mats = textures.getBoxMaterials(itemId);
    if (!mats) return null;
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), mats);
    cube.position.set(0, 0.12, -0.04);
    cube.rotation.set(0.15, 0.65, 0);
    return cube;
  }

  const tex = textures.getItemTexture(itemId);
  if (!tex) return null;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28), mat);
  plane.position.set(0, 0.16, -0.05);
  plane.rotation.y = Math.PI / 5;
  return plane;
}

export class FirstPersonHand {
  constructor(camera, catalog, textures) {
    this.camera = camera;
    this.catalog = catalog;
    this.textures = textures;

    // Shoulder-like pivot positioned at bottom-right of camera view
    this.root = new THREE.Group();
    this.basePos = new THREE.Vector3(0.46, -0.42, -0.58);
    this.root.position.copy(this.basePos);
    this.camera.add(this.root);

    this.skinMat = new THREE.MeshLambertMaterial({ color: '#f5cfa0' });
    this.sleeveMat = new THREE.MeshLambertMaterial({ color: '#38bdf8' });

    // Minecraft / HANKAN style sleek diagonal right arm
    this.armGroup = new THREE.Group();
    this.armGroup.rotation.set(-0.55, 0.38, -0.22);

    const handTip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.22, 0.17), this.skinMat);
    handTip.position.set(0, 0.04, -0.06);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.44, 0.185), this.sleeveMat);
    sleeve.position.set(0, -0.24, 0.04);
    this.armGroup.add(handTip, sleeve);
    this.root.add(this.armGroup);

    // Held tool/block anchor at the fist
    this.itemAnchor = new THREE.Group();
    this.itemAnchor.position.set(-0.02, 0.08, -0.08);
    this.root.add(this.itemAnchor);

    this.currentItemId = null;
    this.swingProgress = 0; // 0 = idle, 0..1 = active swing
    this.swinging = false;
    this.bobPhase = 0;
  }

  setSkin(skin) {
    if (!skin) return;
    if (skin.skinColor) this.skinMat.color.set(skin.skinColor);
    if (skin.shirtColor) this.sleeveMat.color.set(skin.shirtColor);
  }

  setVisible(v) {
    this.root.visible = v;
  }

  setHeldItem(itemId) {
    if (this.currentItemId === itemId) return;
    this.currentItemId = itemId;
    while (this.itemAnchor.children.length > 0) {
      this.itemAnchor.remove(this.itemAnchor.children[0]);
    }
    const mesh = buildHeldItemMesh(itemId, this.catalog, this.textures);
    if (mesh) this.itemAnchor.add(mesh);
    // Show bare arm prominently when empty-handed, slightly tucked when holding a tool/block
    this.armGroup.position.set(mesh ? 0.04 : 0, mesh ? -0.05 : 0.04, mesh ? 0.06 : 0);
  }

  triggerSwing() {
    if (!this.swinging || this.swingProgress > 0.65) {
      this.swinging = true;
      this.swingProgress = 0;
    }
  }

  update(dt, isMoving, isMining) {
    if (isMining && !this.swinging) {
      this.swinging = true;
      this.swingProgress = 0;
    }

    if (this.swinging) {
      this.swingProgress += dt * 4.4; // Snappy ~0.23s Minecraft chop cycle
      if (this.swingProgress >= 1) {
        if (isMining) {
          this.swingProgress %= 1;
        } else {
          this.swingProgress = 0;
          this.swinging = false;
        }
      }
    }

    if (isMoving) this.bobPhase += dt * 9.5;

    // Authentic Minecraft sqrt-sine easing: fast downward strike, smooth ease-out return!
    const p = this.swinging ? this.swingProgress : 0;
    const s1 = Math.sin(Math.sqrt(p) * Math.PI);
    const s2 = Math.sin(p * p * Math.PI);

    const bobX = isMoving ? Math.cos(this.bobPhase * 0.5) * 0.02 : 0;
    const bobY = isMoving ? Math.abs(Math.sin(this.bobPhase * 0.5)) * 0.024 : 0;

    // Inward + forward + downward chop arc
    this.root.position.set(
      this.basePos.x + bobX - s1 * 0.24,
      this.basePos.y - bobY + Math.sin(Math.sqrt(p) * Math.PI * 2) * 0.04 - s2 * 0.08,
      this.basePos.z - s1 * 0.14
    );

    // Natural wrist pitch forward & inward roll
    this.root.rotation.set(
      -s1 * 1.05,
      s1 * 0.52 - s2 * 0.25,
      s1 * 0.42
    );
  }
}

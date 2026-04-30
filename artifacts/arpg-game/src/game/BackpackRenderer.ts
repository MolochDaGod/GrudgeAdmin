import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Inventory } from './Inventory';
import { SURVIVAL_ITEMS } from './survival/SurvivalItems';

/**
 * BackpackRenderer
 *
 * Loads the survival guitar backpack GLB and attaches it to the player group.
 *
 * Cylinder state rules (exact GLB node names):
 *   Cylinder.029 → stick/branch in bag  (hidden when torch is present)
 *   Cylinder.034 → torch in bag         (overrides stick slot)
 *   Cylinder.033 → hatchet in bag
 *   Cylinder.037 → hatchet in bag       (second hatchet loop/ring)
 *   Cylinder.035 → any food in bag
 *   Cylinder.049 → any water in bag
 *   Cylinder.038 → any medical supply in bag
 *   Cylinder.032 → knife in bag AND knife NOT equipped in mainhand
 *
 * Active cylinders glow with a bright emissive tint.
 * Inactive cylinders keep their original material (dimmed).
 *
 * Spring physics:
 *   The bag group position/rotation lag slightly behind the player to produce
 *   a natural cloth-inertia feel when walking, running, or turning.
 */

// ── Emissive color per slot type ─────────────────────────────────────────────
const SLOT_COLORS: Record<string, THREE.Color> = {
  stick:   new THREE.Color(0x8b5a2b),  // warm wood brown
  torch:   new THREE.Color(0xff6600),  // orange fire
  hatchet: new THREE.Color(0x778899),  // steel grey
  food:    new THREE.Color(0x44cc44),  // leaf green
  water:   new THREE.Color(0x2299ff),  // water blue
  medical: new THREE.Color(0xff3333),  // red cross
  knife:   new THREE.Color(0xddaaff),  // pale violet
};

const EMISSIVE_INTENSITY = 1.6;

// Maps cylinder name → slot key
const CYLINDER_SLOT: Record<string, string> = {
  'Cylinder.029': 'stick',
  'Cylinder.034': 'torch',
  'Cylinder.033': 'hatchet',
  'Cylinder.037': 'hatchet',
  'Cylinder.035': 'food',
  'Cylinder.049': 'water',
  'Cylinder.038': 'medical',
  'Cylinder.032': 'knife',
};

// Item IDs that count as "stick"
const STICK_IDS = new Set(['branch_a', 'branch_b', 'wood_chopped']);

// ── Spring physics constants ──────────────────────────────────────────────────
const SPRING_K     = 18;    // stiffness
const SPRING_DAMP  = 8;     // damping
const SWAY_LIMIT   = 0.04;  // max positional offset (metres)
const ROT_LIMIT    = 0.06;  // max rotation sway (radians)

export class BackpackRenderer {
  private root: THREE.Group | null = null;
  private inventory: Inventory;

  // One cloned material per tracked cylinder
  private cylinderMats = new Map<string, THREE.MeshStandardMaterial>();
  // The Three.js Object3D for each named node
  private cylinderNodes = new Map<string, THREE.Object3D>();

  // Spring state
  private vel = new THREE.Vector3();
  private angVel = new THREE.Vector3();
  private offset: THREE.Vector3;       // rest position relative to player
  private lastPlayerPos = new THREE.Vector3();

  // Attach target (playerGroup)
  private playerGroup: THREE.Group;
  private scene: THREE.Scene;

  constructor(
    scene: THREE.Scene,
    playerGroup: THREE.Group,
    inventory: Inventory,
    backOffset = new THREE.Vector3(0, 0.85, 0.22),
  ) {
    this.scene  = scene;
    this.playerGroup = playerGroup;
    this.inventory  = inventory;
    this.offset = backOffset.clone();

    inventory.onChange = (() => {
      const prev = inventory.onChange;
      return () => {
        prev?.();
        this.refreshSlots();
      };
    })();

    this.load();
  }

  private load() {
    const loader = new GLTFLoader();
    loader.load(
      '/models/backpack.glb',
      (gltf) => {
        this.root = gltf.scene;

        // Scale the bag to match player proportions
        this.root.scale.setScalar(0.0042);

        // Initial position/rotation — will be continuously updated in tick()
        this.root.position.copy(this.offset);
        // No Y flip: the GLB ships with the bag body facing +Z (away from
        // the wearer's back) and straps facing -Z (against the back / over
        // the shoulders). A 180° flip here was inverting that and putting
        // the straps on the wrong side of the character.
        this.root.rotation.set(0, 0, 0);

        this.playerGroup.add(this.root);

        // Collect tracked cylinder nodes + clone their materials
        this.root.traverse((obj) => {
          const slot = CYLINDER_SLOT[obj.name];
          if (!slot) return;

          this.cylinderNodes.set(obj.name, obj);

          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;

          const src = Array.isArray(mesh.material)
            ? mesh.material[0]
            : mesh.material;

          if (src instanceof THREE.MeshStandardMaterial) {
            const cloned = src.clone();
            cloned.emissive    = new THREE.Color(0x000000);
            cloned.emissiveIntensity = 0;
            mesh.material = cloned;
            this.cylinderMats.set(obj.name, cloned);
          }
        });

        this.refreshSlots();
      },
      undefined,
      (err) => console.warn('[BackpackRenderer] GLB load error:', err),
    );
  }

  // ── Slot state evaluator ─────────────────────────────────────────────────

  private evaluateSlots(): Record<string, boolean> {
    const bag  = this.inventory.bag;
    const eq   = this.inventory.equipped;

    const hasBagId  = (id: string) => bag.some(i => i.defId === id);
    // Check survival item category via SURVIVAL_ITEMS map
    const hasSurvivalCat = (cat: string) => bag.some(i => {
      const def = SURVIVAL_ITEMS[i.defId];
      return def?.category === cat;
    });

    const hasStick  = [...STICK_IDS].some(id => hasBagId(id));
    const hasTorch  = hasBagId('torch');
    const hasHatchet= hasBagId('hatchet') || hasBagId('axe_fire');
    const hasFood   = hasSurvivalCat('food');
    const hasWater  = hasSurvivalCat('water') || hasBagId('bottle_full') || hasBagId('canteen') || hasBagId('jerrycan');
    const hasMedical= hasSurvivalCat('medical') || hasBagId('bandage') || hasBagId('first_aid') || hasBagId('pills');

    // Knife: in bag AND not equipped in mainhand
    const knifeInBag  = hasBagId('knife');
    const knifeInHand = eq['mainhand']?.defId === 'knife';
    const showKnife   = knifeInBag && !knifeInHand;

    return {
      'Cylinder.029': hasStick && !hasTorch,  // stick slot — hidden when torch present
      'Cylinder.034': hasTorch,               // torch overrides stick
      'Cylinder.033': hasHatchet,
      'Cylinder.037': hasHatchet,
      'Cylinder.035': hasFood,
      'Cylinder.049': hasWater,
      'Cylinder.038': hasMedical,
      'Cylinder.032': showKnife,
    };
  }

  refreshSlots() {
    if (!this.root) return;
    const active = this.evaluateSlots();

    for (const [cylName, mat] of this.cylinderMats) {
      const on   = active[cylName] ?? false;
      const slot = CYLINDER_SLOT[cylName];
      const col  = SLOT_COLORS[slot] ?? new THREE.Color(0xffffff);

      if (on) {
        mat.emissive.copy(col);
        mat.emissiveIntensity = EMISSIVE_INTENSITY;
        mat.needsUpdate = true;
      } else {
        mat.emissive.set(0x000000);
        mat.emissiveIntensity = 0;
        mat.needsUpdate = true;
      }
    }
  }

  // ── Spring physics tick ──────────────────────────────────────────────────

  /**
   * Call every frame from the game loop (before rendering).
   * @param dt      delta-time in seconds
   * @param playerYaw  current player yaw in radians (for sway axis correction)
   */
  tick(dt: number, playerPos: THREE.Vector3, _playerYaw = 0) {
    if (!this.root) return;

    // Player velocity this frame (world space)
    const playerDelta = playerPos.clone().sub(this.lastPlayerPos);
    this.lastPlayerPos.copy(playerPos);

    // Spring toward rest offset (in player-local space)
    // Position spring — displacement is the opposite of player delta (inertia)
    const targetOffset = this.offset.clone();
    const currentPos   = this.root.position.clone();
    const disp         = currentPos.clone().sub(targetOffset);

    // Spring force: F = -k*x - damp*v
    const springForce = disp.clone().multiplyScalar(-SPRING_K)
      .addScaledVector(this.vel, -SPRING_DAMP);

    // Inertia: player acceleration pushes bag opposite direction
    const inertia = playerDelta.clone().multiplyScalar(-6);

    this.vel.addScaledVector(springForce, dt);
    this.vel.add(inertia);

    // Clamp velocity
    if (this.vel.length() > 0.5) this.vel.setLength(0.5);

    const newPos = currentPos.clone().addScaledVector(this.vel, dt);

    // Clamp displacement from rest
    const dispFromRest = newPos.clone().sub(targetOffset);
    if (dispFromRest.length() > SWAY_LIMIT) {
      dispFromRest.setLength(SWAY_LIMIT);
      newPos.copy(targetOffset).add(dispFromRest);
    }

    this.root.position.copy(newPos);

    // Rotation spring — sway around X (pitch) and Z (roll) based on sway.
    // targetRot.y is purely informational here — Y is set once at load time
    // and the spring only manipulates X and Z — but keep it in sync with
    // the load-time rotation to avoid future-foot-gun confusion.
    const targetRot = new THREE.Vector3(0, 0, 0);
    const rotDisp   = new THREE.Vector3(
      this.root.rotation.x - targetRot.x,
      0,
      this.root.rotation.z - targetRot.z,
    );

    const rotSpring = rotDisp.clone().multiplyScalar(-SPRING_K)
      .addScaledVector(this.angVel, -SPRING_DAMP);
    const rotInertia = new THREE.Vector3(
      playerDelta.z * -3,   // pitch from forward motion
      0,
      playerDelta.x * 3,    // roll from strafe
    );

    this.angVel.addScaledVector(rotSpring, dt);
    this.angVel.add(rotInertia);
    if (this.angVel.length() > 0.4) this.angVel.setLength(0.4);

    const newRx = THREE.MathUtils.clamp(
      this.root.rotation.x + this.angVel.x * dt,
      targetRot.x - ROT_LIMIT,
      targetRot.x + ROT_LIMIT,
    );
    const newRz = THREE.MathUtils.clamp(
      this.root.rotation.z + this.angVel.z * dt,
      targetRot.z - ROT_LIMIT,
      targetRot.z + ROT_LIMIT,
    );

    this.root.rotation.x = newRx;
    this.root.rotation.z = newRz;
  }

  dispose() {
    if (this.root) {
      this.playerGroup.remove(this.root);
      this.root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          (Array.isArray(m.material) ? m.material : [m.material]).forEach(mat => mat.dispose?.());
          m.geometry?.dispose();
        }
      });
    }
  }
}

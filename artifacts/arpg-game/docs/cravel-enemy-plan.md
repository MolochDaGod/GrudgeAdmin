# Cravel — Enemy Design Plan

A planning document for integrating the **Cravel** enemy (a quadruped
predator) into Grudge Nexus. Covers asset preparation, colliders,
animation graph, AI state machine, pathfinding, and combat moveset.

> **Source asset (must be attributed in credits)**
> *Nexu* by **AllThingsSaurus** — Sketchfab,
> [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/),
> <https://sketchfab.com/3d-models/nexu-ee03db072af54eaebd303a11183f310e>

---

## 1. Asset audit (what shipped)

Inspected `attached_assets/nexu_1777412274350.glb`.

| Property | Value |
|---|---|
| Format | glTF 2.0 binary (GLB) |
| File size | 1.47 MB |
| Meshes | 2 (main `nexu_mesh_nexu_mat_0` + `nexu_mesh_shadow__0`) |
| Vertices (main) | 2,898 |
| Skin / joints | 1 skin · 49 bones |
| Materials | 2 (main PBR + shadow plane) |
| Textures | 1 (embedded) |
| Animations | 6 clips (see §4) |
| Mesh bbox (model units) | X 1.99 · Y 1.92 · Z 5.72 |

**Skeleton highlights** — proper full quadruped rig:

- spine chain: `pelvis → spine → spine1 → spine2 → neck → head → jaw`
- jaw + tongue (2 bones) — needed for bite VFX timing
- 6-segment tail (`tail_01..04` + `tail_L_05/06`, `tail_R_05/06`)
- 4 legs: front uses `clav/upperarm/forearm/hand/toes`, hind uses
  `thigh/calf/foot/toe/ball`
- VFX helpers already in rig — **use these as anchor points**, do not
  duplicate them as Three.js Object3Ds:
  - `TronTrail_claw_017` — claw swipe trail
  - `vfx_bite_023`, `TronTrail_bite_026` — bite hit point + trail
  - `streaks_top_024`, `streaks_bottom_025` — bite recoil streaks
  - `TronTrail_tail_036` — tail-whip trail
  - `UI_ref_027` — HUD anchor (health bar billboard)
  - `center_ref_046` — body centroid (camera target / floating numbers)
  - `feet_ref_047` — ground reference (footstep VFX, dust)

---

## 2. Asset preparation

### 2.1 Format / pipeline

- **Keep as `.glb`** — the rest of the project's enemies use FBX, but
  GLB is already supported by `AssetManager` (the player template loads
  via `GLTFLoader`). Cravel will use the same loader, so no new pipeline
  is needed.
- **Path**: copy to `artifacts/arpg-game/public/models/enemies/cravel/cravel.glb`.
- **Drop the embedded shadow mesh** (`nexu_mesh_shadow__0`) on load —
  the project uses real shadow maps. Keeping it would Z-fight with the
  ground. Detach in `cloneEnemyTemplate` after clone:
  ```ts
  template.group.traverse(o => {
    if (o.name === 'nexu_mesh_shadow__0') o.parent?.remove(o);
  });
  ```
- Texture is embedded — no separate `texturePath` needed. This means
  `EnemyModelDef` should be extended (see §8) so `texturePath` is
  optional for GLB enemies.

### 2.2 Scale and orientation

| Axis | Raw extent | Notes |
|---|---|---|
| X (width) | 1.99 | Across shoulders/hips |
| Y (height) | 1.92 | Floor to top of spike crest |
| Z (length) | 5.72 | nose-to-tail |

Forward axis is **-Z** (head sits at the negative Z extent). This
matches Three.js / glTF convention, no rotation needed.

**Target in-world size**: a Cravel should read as a **lion-class
predator** — about the size of a tiger but lower-slung. Shoulder
height ≈ 1.4 m, body length (nose-to-rump excluding tail) ≈ 2.4 m.

The model includes a long whip-tail (≈ 2.5 m of the 5.72 m length is
tail). Useful target dims:

- Shoulder height ≈ 1.4 m → divide raw Y by ~1.37
- → **uniform `scale ≈ 0.73`** (≈ `1.4 / 1.92`)

After scaling: roughly 1.45 wide × 1.4 tall × 4.2 long (with tail). This
fits the existing `arenaRadius = 28` grid sanely and matches the player
height (player is ~1.8 m tall).

**`yOffset`**: `0`. The existing `footOffsetY` auto-computation in
`AssetManager.loadGLTFEnemy` (already used for the player) measures the
scaled bbox bottom and lifts the group so feet plant at `y = 0`. Do not
hard-code an offset — let the pipeline compute it.

### 2.3 Material tweaks

- Force `material.side = THREE.FrontSide` (single-sided is fine, source
  may be `DoubleSide`).
- Set `material.envMapIntensity = 0.6` to read the IBL like other
  enemies and not blow out under the project's PMREM env.
- Keep PBR roughness/metalness as authored (model is a fleshy
  rough material — looks correct under existing lighting).

---

## 3. Colliders & hitboxes

Two collider layers: **broad** (movement / arrows / spells)
and **narrow** (per-bone hit detection for crits and combat reactions).
Cravel is a *quadruped*, so its body capsule is **horizontal**,
unlike the upright humanoid enemies.

### 3.1 Broad body capsule (movement + projectile sweep)

- Shape: capsule, axis = local Z, radius `0.55 m`, length `1.6 m`
  (so total extent = `2.7 m`, covers shoulders to hips, ignores tail).
- Local centre offset: `(0, 0.7, -0.4)` — shifted forward of the pelvis,
  centred at chest height.
- Layer: `Layers.ENEMY` (existing).
- This is what `EnemyBrain` already drives via YUKA — only the dimensions
  change (humanoids use `~0.4 m` radius, vertical capsule).

### 3.2 Per-bone hitboxes (combat / crits)

Attach as `THREE.Object3D` children of the listed bones, with a `Sphere`
or small `Box3` as their `userData.hitbox`. The existing `BVHRaycast`
system will pick them up; add them to a new `Layers.ENEMY_HITBOX` mask.

| Bone | Shape | Tag | Crit mult |
|---|---|---|---|
| `head_019` | sphere r 0.32 | `head` | ×2.0 |
| `jaw_020` | sphere r 0.22 | `head` | ×2.0 |
| `spine2_06` | sphere r 0.45 | `torso` | ×1.0 |
| `pelvis_03` | sphere r 0.40 | `torso` | ×1.0 |
| `upperarm_L/R_*` | sphere r 0.20 | `limb` | ×0.7 |
| `thigh_L/R_*` | sphere r 0.22 | `limb` | ×0.7 |
| `tail_03_030` | sphere r 0.18 | `tail` | ×0.5 |

**Weak point** — the spike crest along the spine. Shooting `head` while
Cravel is in `BITE_RECOVER` (jaw open, head exposed) applies
`×3.0` damage. This becomes a tactical "stagger window".

### 3.3 Active attack hitboxes (damage windows)

Spawn-on-frame, despawn-on-recover. Driven by `mixer.time` against the
animation clip:

| Move | Bone anchor | Shape | Active window | Damage tag |
|---|---|---|---|---|
| Bite | `vfx_bite_023` (already in rig) | sphere r 0.6 | `1.55 – 2.05 s` of `bite` | `bite` |
| Scratch | `TronTrail_claw_017` | capsule r 0.4, len 1.0 | `1.10 – 1.55 s` of `scratch` | `claw` |
| Tail whip | `TronTrail_tail_036` | sphere r 0.7, swept | `1.20 – 1.70 s` of `tailwhip` | `blunt` |

These windows are tuned from the animation lengths (§4) — they should
be exposed as data so designers can tune without recompiling:

```ts
interface AttackFrame {
  clip: string;
  start: number;   // seconds from clip start
  end: number;
  anchor: string;  // bone name
  shape: 'sphere'|'capsule';
  radius: number;
  length?: number;
  damage: number;
  knockback: number;
  poise: number;   // poise damage applied to player block
  tag: 'bite'|'claw'|'blunt';
}
```

---

## 4. Animation graph

Available clips (verified from GLB):

| Clip name in GLB | Game key | Duration | Loop | Notes |
|---|---|---|---|---|
| `gen_nexu_idle` | `idle` | 9.17 s | yes | Long, breathy — good for ambient |
| `gen_nexu_bite` | `attack_bite` | 4.67 s | once | Wind-up + lunge + chew + recover |
| `gen_nexu_scratch` | `attack_claw` | 3.90 s | once | Two-paw rake |
| `gen_nexu_tailwhip` | `attack_tail` | 2.73 s | once | 270° tail sweep |
| `gen_nexu_gethit` | `hit_react` | 2.07 s | once | Flinch / step back |
| `gen_nexu_death` | `death` | 1.17 s | once, clamp | Collapse forward |

### 4.1 The locomotion gap

**There is no walk, run, turn, or sprint clip.** This is the single
biggest authoring problem. Three options, in increasing quality:

1. **Procedural locomotion (recommended baseline)** — drive the leg
   bones from a 4-leg gait phase generator (similar to
   `LocomotionAnimator.ts`'s spine sway), retargeted to the
   front/hind bone chains. Ship in v1, sufficient for chase/idle.
2. **Animation-blend hack** — loop `idle` at 0.0× speed when stationary;
   when moving, additively rotate `pelvis` + alternating front/hind
   `thigh/upperarm` bones with a sine wave proportional to YUKA
   `vehicle.velocity.length()`. Foot IK pinned via `feet_ref_047`. Cheap
   but readable.
3. **Author / source clips** — commission or scavenge a
   `walk` and `run` clip. Best long term but out of scope right now.

The plan ships **option 2** in v1 and leaves option 3 as a
follow-up task (§9).

### 4.2 Animation state machine (the mixer-side state, distinct from AI)

```
                 ┌──────────┐
                 │   IDLE   │ (gen_nexu_idle, looped, weight 1)
                 └────┬─────┘
                      │ velocity > 0.5 m/s
                      ▼
                 ┌──────────┐
                 │   MOVE   │ (procedural; idle at 0× weight)
                 └────┬─────┘
       ┌──────────────┼───────────────┐
       │              │               │
attack=bite     attack=claw      attack=tail
       ▼              ▼               ▼
 ┌──────────┐  ┌──────────┐    ┌────────────┐
 │   BITE   │  │  SCRATCH │    │  TAILWHIP  │
 │ (4.67 s) │  │ (3.90 s) │    │  (2.73 s)  │
 └────┬─────┘  └────┬─────┘    └─────┬──────┘
      │             │                │
      └─────────┬───┴────────────────┘
                │ on clip end
                ▼
          back to MOVE/IDLE

  HIT_REACT (2.07 s) — interrupts MOVE/IDLE on damage; can interrupt
                       BITE/SCRATCH/TAILWHIP only if poise broken
                       (poise resets each attack).

  DEATH (1.17 s, clamp at last frame) — terminal, removes brain.
```

Crossfade times: 0.15 s for everything except DEATH (0 s).
Attack clips use `LoopOnce` + `clampWhenFinished`.

---

## 5. AI behaviors

Cravel slots into the existing `EnemyRole.MELEE` archetype but
diverges from current melee enemies in three ways:

1. **Three attacks** instead of one (`bite`, `scratch`, `tailwhip`),
   chosen by range and angle.
2. **Pounce** — a leap-attack approach instead of just running into
   melee range.
3. **Circling** — when player is blocking, Cravel circles to hit a
   flank.

### 5.1 State machine (extends `CombatState`)

Add three new states; reuse the rest:

```
IDLE / WANDER     unchanged
ALERT             unchanged (alertTimer-based)
PURSUE            unchanged — but pounces if dist 6–10 m & path clear
CIRCLE  ← NEW     orbit player at engageRange when player.isBlocking
COMBAT            replaces single attack with pickAttack()
POUNCE  ← NEW     ballistic leap, 1.0 s air time, ends in scratch
RECOVER ← NEW     2.0 s post-attack vulnerability window
FLEE              unchanged (low HP only)
DEAD              new, holds death pose
```

### 5.2 Attack selection (`pickAttack`)

Run when entering `COMBAT`:

```
distance < 1.8  &  player roughly in front  →  BITE
distance < 2.4  &  player roughly in front  →  SCRATCH
player behind   &  distance < 3.0           →  TAILWHIP
otherwise                                    →  reposition (CIRCLE/PURSUE)
```

Cooldowns per move so the same move can't spam:

| Move | Per-instance CD | Global "any attack" CD |
|---|---|---|
| Bite | 4.0 s | 1.5 s |
| Scratch | 3.0 s | 1.5 s |
| Tail whip | 5.0 s | 1.5 s |
| Pounce | 7.0 s | (independent) |

### 5.3 Pounce (CIRCLE → POUNCE → COMBAT)

Trigger: in `PURSUE`, distance to player ∈ [6 m, 10 m], LOS clear,
pounce CD ready, RNG roll 35 %.

Mechanic:
- Detach from YUKA steering for 1.0 s.
- Compute ballistic vector to a point 1.5 m past the player's current
  position (slight overshoot → guarantees scratch lands).
- Play `attack_claw` clip during the leap (its windup phase reads as
  the takeoff).
- Apply gravity manually `g = 18 m/s²`, vertical impulse such that peak
  height = 2.5 m.
- On landing: spawn the scratch hitbox (§3.3) for the normal window,
  then re-attach to YUKA, transition to `RECOVER`.

### 5.4 RECOVER

After any attack ends, hold position (max speed 0.8 m/s, no attacks)
for 2.0 s. This is the player's punish window — head crit ×3.0 applies.
Visually: jaw stays open from the bite recover frames, breathing heavy.
Audio cue: deep growl loop.

### 5.5 Pack behavior (future hook, not v1)

Stub a `pack: PackId | null` field on the brain. When ≥ 2 Cravels
share a pack, only one may be in `COMBAT` at a time — others stay in
`CIRCLE`. Wait for the existing `NPCBrain` group-coordination work.

---

## 6. Pathfinding

Reuse the existing **YUKA** stack — Cravel does not need a new system.
Specifics:

- **Vehicle config**:
  - `maxSpeed`: 6.5 m/s (faster than default melee 5.5)
  - `maxForce`: 24
  - `mass`: 2 (heavier — slower turns, better separation behavior)
  - `boundingRadius`: 1.0 (matches body capsule, used for separation)
- **Steering behaviors**:
  - existing `WanderBehavior` for IDLE
  - existing `PursuitBehavior` (factor 0.20 — predicts player further
    out than humanoids because Cravel runs faster)
  - new `OffsetPursuitBehavior` for CIRCLE — orbit at engageRange + 0.5
  - new `SeparationBehavior` (radius 2.5) when pack hook lands
- **Obstacle avoidance**: add `ObstacleAvoidanceBehavior` with the
  static building list (already exposed via `SpatialTracker`). Cravel
  is large; without this, it will clip into buildings during pounce.
- **Slope handling**: project YUKA's flat 2D solution onto terrain via
  `GroundSampler.sampleHeight(x, z)` each frame (already used by
  player). Pounce ignores ground sampling and uses true 3D ballistic.
- **Path queries**: not needed v1 — chase + steering is enough on the
  existing arena. If we later add a navmesh, plug it via
  `YUKA.NavMeshLoader` and add a `FollowPathBehavior` for ALERT-state
  patrol routes.

---

## 7. Combat data (single source of truth)

Define everything Cravel-specific in one file:

```ts
// artifacts/arpg-game/src/game/enemies/CravelDef.ts
export const CRAVEL: EnemyArchetype = {
  key: 'cravel',
  modelPath: '/models/enemies/cravel/cravel.glb',
  scale: 0.73,
  yOffset: 0,

  // Stats
  maxHealth: 220,
  damageMultiplier: 1.0,
  expReward: 65,
  tier: 2,

  // Movement
  walkSpeed: 1.6,
  runSpeed: 6.5,
  pounceSpeed: 12.0,
  turnRate: 6.0,         // rad/s

  // Combat ranges
  alertRange: 30,
  engageRange: 2.4,
  fleeHpRatio: 0.0,      // never flees (apex predator)
  poiseMax: 80,
  poiseRegenPerSec: 20,

  // Body
  capsule: { radius: 0.55, length: 1.6, offset: [0, 0.7, -0.4] },

  // Hitboxes (per-bone, see §3.2)
  hitboxes: [...],

  // Moves (see §3.3 + §5.2)
  moves: {
    bite:    { clip: 'gen_nexu_bite',     dur: 4.67, cd: 4.0,
               windows: [{ start: 1.55, end: 2.05, dmg: 38,
                           kb: 6, poise: 60, anchor: 'vfx_bite_023',
                           shape: 'sphere', radius: 0.6, tag: 'bite' }] },
    claw:    { clip: 'gen_nexu_scratch',  dur: 3.90, cd: 3.0,
               windows: [{ start: 1.10, end: 1.55, dmg: 22,
                           kb: 4, poise: 30, anchor: 'TronTrail_claw_017',
                           shape: 'capsule', radius: 0.4, length: 1.0,
                           tag: 'claw' }] },
    tail:    { clip: 'gen_nexu_tailwhip', dur: 2.73, cd: 5.0,
               windows: [{ start: 1.20, end: 1.70, dmg: 28,
                           kb: 9, poise: 50, anchor: 'TronTrail_tail_036',
                           shape: 'sphere', radius: 0.7, tag: 'blunt' }] },
  },

  // Animation routing
  anims: {
    idle:    'gen_nexu_idle',
    hit:     'gen_nexu_gethit',
    death:   'gen_nexu_death',
    // No walk/run — procedural locomotion module handles it.
  },

  // Loot
  lootTableId: 'tier2-beast',
};
```

A new `EnemyArchetype` type extends today's `EnemyModelDef` with the
fields above (move tables, capsule, hitboxes, stats). Old enemies stay
working with their slim defs by treating the new fields as optional and
falling back to the current behaviour when absent.

---

## 8. Integration steps (build-time checklist)

The plan is intentionally split into independently shippable steps so
each can be PRed separately.

1. **Asset**: copy GLB to
   `public/models/enemies/cravel/cravel.glb`, add credit line to
   project README and to in-game credits screen.
2. **Loader**: extend `EnemyModelDef` to allow `glbPath?: string` and
   `texturePath?: string`. Add `loadEnemyGLB(def)` to `AssetManager`,
   mirror the existing FBX path for footOffsetY, mixer creation,
   shadow-mesh stripping.
3. **Type extension**: add `EnemyArchetype` (super-set of
   `EnemyModelDef`) in a new `enemies/types.ts`. Register `CRAVEL` in
   `enemies/CravelDef.ts` and append to the existing `ENEMY_DEFS` so
   it's spawnable by the wave system unchanged.
4. **Procedural locomotion**: new `QuadrupedLocomotion` class in
   `game/QuadrupedLocomotion.ts`, mirroring `LocomotionAnimator.ts`
   but driving 4 legs.
5. **Hitbox system**: add `EnemyHitboxRig` helper that walks the bone
   list from the def, attaches `Object3D` proxies, registers them with
   `BVHRaycast` under `Layers.ENEMY_HITBOX`. Generic for future
   creatures.
6. **AI extensions**: extend `EnemyBrain` with `pickAttack`, `CIRCLE`,
   `POUNCE`, `RECOVER` states; gate behind `def.archetype === 'beast'`
   so existing humanoids are unaffected.
7. **Combat tick**: in `EnemyManager.update`, when an attack window is
   active, sphere/capsule-cast at the bone anchor against the player
   capsule. Apply damage + knockback + poise. Spawn `CombatFX` at the
   anchor.
8. **Bestiary entry**: add Cravel to
   `src/data/bestiary.ts` so the new Bestiary book unlocks an entry on
   first kill (ties into the previously-shipped book UI).
9. **Spawn balancing**: gate Cravel behind `wave >= 4` initially; tune
   `tier2-beast` loot table.

---

## 9. Known follow-ups (out of v1 scope)

- **Authored walk / run / turn clips** — replace procedural locomotion
  for higher-fidelity motion.
- **Roar telegraph** — a 1.5 s pre-pounce vocal cue with no movement,
  giving the player time to dodge. Needs a new clip.
- **Pack coordination** — see §5.5.
- **Material polish** — author normal + AO maps for the existing
  diffuse texture so the muscle definition reads under harsh sunlight.

---

## 10. Quick reference card

```
Cravel (cravel) · tier 2 beast
HP 220  ·  Speed 6.5 m/s  ·  Pounce 12 m/s
Body capsule:   r 0.55 · L 1.6 · horizontal
Crit zones:     head ×2.0  ·  open-mouth window ×3.0
Moves:          Bite 38d  ·  Scratch 22d  ·  Tail 28d  ·  Pounce(claw)
Recovery:       2.0 s after every attack
HP-flee:        never (apex predator)
Animations:     6 clips, locomotion procedural
```

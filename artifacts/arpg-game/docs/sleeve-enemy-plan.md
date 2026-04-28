# Sleeve — Enemy Design Plan

A planning document for integrating the **Sleeve** — a fleshy, eyeless,
wide-grinning humanoid abomination — into Grudge Nexus as the
project's first **bipedal monster** archetype. Covers asset prep,
colliders, animation graph, AI, pathfinding, and combat moveset.

> **License — clean** ✅
>
> Source: *Monster* by **Jody3981** on Sketchfab,
> [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/),
> <https://sketchfab.com/3d-models/monster-1097d80c4dc34f4499beb42c3d80928b>
>
> Permissive — modification allowed, commercial release allowed,
> attribution required. **Add credit line** to the in-game credits
> screen + `CREDITS.md`:
>
> > "Sleeve" model — *Monster* by Jody3981 (Sketchfab),
> > licensed under CC-BY-4.0.

---

## 1. Asset audit (what shipped)

Inspected `attached_assets/monster_1777416055663.glb`.

| Property | Value |
|---|---|
| Format | glTF 2.0 binary (GLB) |
| File size | 7.5 MB |
| Meshes | 1 (`mesh_1_Mat_0`) |
| Vertices | 3,605 (low-poly — fine) |
| Skin / joints | 1 skin · **69 bones** (standard humanoid) |
| Materials | 1 (PBR-friendly, 3 embedded textures: probably color/normal/roughness or AO) |
| Animations | **1 clip** — `CINEMA_4D_Main` (17.33 s, 114 channels) |
| Mesh bbox (model units, **C4D centimetres**) | X 256 · Y 296 · Z 138 |

### 1.1 Skeleton (69-bone humanoid biped)

Clean naming, easy to work with. The hierarchy is:

- spine: `_rootJoint → hips_01 → spine_012 → chest_013 → neck_061 → head_062 → jaw_065`
- arms: `chest → L/R_shoulder → L/R_arm → L/R_elbow → L/R_wrist → L/R_(thumb1/Joint_3/ring1/pink1)…`
  - **Five fingers per hand**, three phalanges each. Thumbs are real;
    the index fingers use `Joint_3`, `Joint_3_2`, `Joint_3_3` naming
    instead of `index1/2/3` — a quirk to remember when binding hand
    poses by name.
- legs: `hips → L/R_leg → L/R_knee → L/R_ankle → L/R_foot → L/R_toes`
- **`jaw_065`** is rigged separately — we can drive it for snarl /
  grin-wider attack windups.

### 1.2 Visual character (from concept image)

- Naked, muscular, anatomically male humanoid (no genitals modelled —
  smooth crotch, fine for any rating).
- **Eyeless wide grin** — two black sockets where eyes should be, full
  toothy ear-to-ear smile. Pure horror archetype.
- Pale fleshy skin with prominent vascular detail. Looks "freshly
  unwrapped".
- Clawed hands and feet with hoof-like toenails (rendered as small
  dark stubs).
- Hunched shoulders, slightly forward-leaning posture.

This nails the project's "Sleeve" lore — newly hatched humanoid
abominations with wide grin and no sight. They're the project's
**unsettling brute**.

### 1.3 The animation problem

A single 17.33-second clip named `CINEMA_4D_Main` with only 114
channels (vs ~280–310 for fully-animated bones × 3 channels). This
strongly implies the clip is either:

- **(A) A single multi-segment timeline** the artist set up as
  "demo reel" — some seconds idle, some walk, some attack, some
  death. Needs in-engine inspection (play the clip with a slider
  visible, watch what happens at each timestamp), then slice into
  named sub-clips with `THREE.AnimationUtils.subclip(clip, name,
  startFrame, endFrame, fps)`.
- **(B) A single idle + breathing loop** that ignores legs/jaws.
  In which case the asset has no usable locomotion or attacks and
  we'd need a different source for those.

**Resolution path** (whichever the inspection reveals):

1. **First do an inspection pass** — load the GLB in a quick test
   route, print `clip.duration` and let it loop for ~20 s at 0.5×
   speed. Note transitions visually. Document the segment table in
   this file.
2. **If (A)**: slice into `idle`, `walk`, `attack`, `death`,
   `hit_react`, etc. via `subclip` calls in `AssetManager` post-load.
3. **If (B)** (or even if (A) is incomplete): retarget Mixamo
   humanoid animations onto this rig. The 69-bone hierarchy maps
   cleanly to Mixamo (`Hips`, `Spine`, `Chest`, `Neck`, `Head`,
   `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand`, …). Use
   `three-mixamo-retarget` or a hand-written name-map + bone-rotation
   adjustment. We can then pull "zombie", "monster", or "creature"
   library clips from Mixamo (CC0) for free.

This plan **assumes (B)** worst-case and budgets a **Mixamo retarget
pipeline** as the v1 path. If (A) turns out to ship usable subsegments,
they slot in for free as additional clips.

---

## 2. Asset preparation

### 2.1 Format / pipeline

- **Format**: keep `.glb`, route through `AssetManager` GLB loader.
- **Path**: `artifacts/arpg-game/public/models/enemies/sleeve/sleeve.glb`.
- **Mixamo clips path** (v1): bundle ~6 clips as a separate
  `sleeve-anims.glb` (one per intent) so we can iterate on motion
  without touching the mesh GLB. ~200–400 KB per clip after
  draco/meshopt.

### 2.2 Scale and orientation

Raw bbox extents in **Cinema 4D centimetres**:

| Axis | Extent (cm) | Maps to |
|---|---|---|
| X | 256 | Across outstretched arms (T-pose width) |
| Y | 296 | Floor to top of head |
| Z | 138 | Front-to-back (chest/back depth) |

Target world-space height: ~**2.4 m** (a hulking but not boss-scale
brute). Scale = 2.4 m / 296 cm = **0.0081** → round to **`scale: 0.008`**.

Origin: bbox.min.y = -0.69 (essentially zero), so the pivot is at
the **feet** — `yOffset = 0`, the existing `footOffsetY` auto-compute
will plant cleanly.

Forward axis: standard humanoid rigs from C4D usually face **+Z** but
we can't be sure without inspection. **Inspect at integration time** —
spawn one in the test arena, look at which way the navel points
relative to the world axis, and set `forwardAxis: '+z'|'-z'`
accordingly (same flag introduced for Bear, see bear plan §2.2).

### 2.3 Material upgrade

The shipped material is generic ("`material`" — no name). Three
textures embedded — likely color, normal, and one of {roughness, AO,
emissive}. At load:

```ts
group.traverse(o => {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh) return;
  const m = mesh.material as THREE.MeshStandardMaterial;
  m.envMapIntensity = 0.6;
  m.roughness = Math.max(0.55, m.roughness);  // skin should not be glossy
  m.metalness = 0.0;
  // tint the eye sockets darker if they read flat — handled by
  // a small emissive map masked to the eye region (post-v1).
});
```

### 2.4 Eye-socket emissive accent (post-v1 polish)

The two eye holes look painted-flat in the source. To sell the
"empty pits" horror beat, generate a tiny emissive mask that pushes
the socket pixels toward black with a soft red rim. Authoring a
58×58 mask is a half-hour task once the UVs are inspected. **Not a
v1 requirement.** Listed in §9.

---

## 3. Colliders & hitboxes

Sleeve is the project's first **vertical biped** monster, so its
collider layout matches the player rather than a quadruped.

### 3.1 Broad body capsule

| Property | Value |
|---|---|
| Axis | Y (vertical) |
| Radius | 0.55 m |
| Length | 1.8 m (capped — head sits in a sphere on top) |
| Centre offset | (0, 1.0, 0.0) |

YUKA `boundingRadius = 0.6` (slightly above body radius for
forgiveness). Same as the player capsule pattern — the existing
combat code can treat Sleeve as a "large humanoid" without new logic.

### 3.2 Per-bone hitboxes

| Bone | Shape | Tag | Crit mult |
|---|---|---|---|
| `head_062` | sphere r 0.22 | `head` | ×2.0 |
| `jaw_065` (when grin clip plays) | sphere r 0.18 | `head` (open) | ×3.0 |
| `chest_013` | sphere r 0.40 | `torso_top` | ×1.0 |
| `spine_012` | sphere r 0.35 | `torso_mid` | ×1.0 |
| `hips_01` | sphere r 0.32 | `torso_bot` | ×1.0 |
| `L_arm_015` / `R_arm_00` | sphere r 0.18 | `limb` | ×0.6 |
| `L_leg_02` / `R_leg_07` | sphere r 0.20 | `limb` | ×0.6 |

The "grin-wider" jaw window is a deliberate punish opportunity —
between attack windups, the Sleeve briefly opens wide and exposes
its skull's interior, shifting head crit from ×2.0 to ×3.0 for
~0.4 s. Players who learn this beat one-shot on a clean head crit.

### 3.3 Active attack hitboxes

| Move | Bone anchor | Shape | Active window | Damage tag |
|---|---|---|---|---|
| Claw swipe (L) | `L_wrist_017` | capsule r 0.30 × len 0.7 | 0.30 – 0.50 s of attack | `claw` |
| Claw swipe (R) | `R_wrist` | capsule r 0.30 × len 0.7 | 0.55 – 0.75 s of attack | `claw` |
| Bite lunge | `jaw_065` | sphere r 0.35 (sweep) | 0.40 – 0.65 s of bite | `bite` |
| Stomp | `R_foot_010` | cylinder r 0.45 × h 0.2 | 0.40 – 0.55 s of stomp | `blunt` (AOE) |

Note the **two-swipe attack** (mirroring Bear's 1-2 combo
pattern) — Sleeve uses both hands rapidly, with the right hand's
hitbox firing strictly after the left's. Different visual rhythm
than Bear (faster, more frantic) but same data shape.

---

## 4. Animation graph

The graph assumes the Mixamo retarget pipeline (path B from §1.3).
If sliced sub-clips from `CINEMA_4D_Main` (path A) prove usable,
they slot in for the same state names.

```
                ┌──────────────┐
                │  IDLE        │ idle_loop (looped, 0.20s xfade)
                │              │ +random `idle_grin` one-shot every 8-14s
                └────┬─────────┘
                     │ player detected within alertRange
                     │ AND LOS ≥ 0.4 s
                     ▼
                ┌──────────────┐
                │  ALERT       │ alert_oneoff (1.5s) — cocks head,
                │              │ jaw widens. NO commit yet.
                └────┬─────────┘
                     │ commit
                     ▼
                ┌──────────────┐
                │  PURSUE      │ walk loop (under 6 m) / run loop
                │              │ (above 6 m). Uses turn-in-place
                │              │ clips when |Δyaw| > 90°.
                └────┬─────────┘
                     │ inside attackRange (~1.6 m)
                     ▼
                ┌──────────────┐ on miss → RECOVER (0.5 s)
                │  COMBAT      │ on hit  → continue or COMBO
                │  picks one:  │
                │   claw1-2    │ 70% — primary
                │   bite-lunge │ 20% — used when player blocking
                │   stomp      │ 10% — used when player adjacent (AOE)
                └────┬─────────┘
                     │
                     ▼
                ┌──────────────┐
                │  HIT_REACT   │ light (0.4 s) or heavy (1.0 s)
                │              │ heavy stagger when poise broken
                └──────────────┘
                
                ┌──────────────┐
                │  DEATH       │ ragdoll-on-completion: clip plays for
                │              │ 1.2 s, then collider becomes static.
                └──────────────┘
```

### 4.1 Clip table

| State | Clip key | Source | Loop / once |
|---|---|---|---|
| idle | `sleeve_idle` | Mixamo "Idle" or sliced 0–3 s | loop |
| idle_grin | `sleeve_idle_grin` | Mixamo "Yelling" jaw isolated, OR from sliced segment | once |
| alert | `sleeve_alert` | Mixamo "Looking around" | once |
| walk | `sleeve_walk` | Mixamo "Zombie walk" or "Drunk walk" — match the unsettling gait | loop |
| run | `sleeve_run` | Mixamo "Zombie run" | loop |
| turn90L/R | `sleeve_turn_L/R` | Mixamo "Turn 90 degree" | once |
| claw | `sleeve_claw_combo` | Mixamo "Zombie attack" or "Bear swipe" | once |
| bite | `sleeve_bite` | Mixamo "Standing biting torso" (yes, it exists) | once |
| stomp | `sleeve_stomp` | Mixamo "Jumping down" | once |
| hit_light | `sleeve_hit_light` | Mixamo "Hit reaction" | once |
| hit_heavy | `sleeve_hit_heavy` | Mixamo "Hit reaction 2" | once |
| death | `sleeve_death` | Mixamo "Falling back death" | once, clamp |

All Mixamo clips are CC0 / royalty-free for personal & commercial
use. Citation not required.

### 4.2 Unsettling-gait notes

The horror-archetype design hinges on **wrong-feeling motion**. A few
runtime tweaks even on stock Mixamo clips:

- Slow `walk` to **0.85× speed** (uncanny shamble).
- Slightly random `mixer.timeScale` jitter on `idle` (range 0.93–1.07,
  refresh every 2 s) — head twitches and breath irregularity.
- Lock `head_062` rotation toward the player with a small lerp during
  IDLE/ALERT/PURSUE — Sleeve "tracks" the player even when its body
  hasn't turned yet. Headphones-on this reads as deeply unsettling.

---

## 5. AI behaviors

The Sleeve is a **fast-but-fragile bruiser** — closes distance
aggressively, hits hard, dies fast (relative to Bear). It's the
project's "horror swarm" candidate (multiple Sleeves at once is the
intended encounter shape).

### 5.1 State machine

```
IDLE          — wanders within an 8 m patrol box

ALERT         — cocks head + jaw-grin telegraph (1.5 s).
                NO chase yet — player has the full clip duration to
                back off behind cover.

PURSUE_WALK   — within 6 m at 1.7 m/s (uncanny shamble)
PURSUE_RUN    — beyond 6 m at 5.5 m/s (frantic sprint)

COMBAT        — within attackRange. Picks claw / bite / stomp by:
                - claw (70%): default
                - bite (20%): if player guard up in last 0.5 s
                - stomp (10%): if 2+ Sleeves within 1.0 m of player
                  (AOE hit on the cluster — friendly-fire-safe)

HIT_REACT     — light/heavy by poise damage threshold

DEATH         — terminal
```

### 5.2 Pack behavior (multi-spawn)

When ≥ 2 Sleeves are alive within a 12 m bubble, they **stagger their
attack windows**:

- Sleeve A enters COMBAT, locks "active" status for 0.6 s.
- Sleeve B in COMBAT range checks: if A is active, B holds at
  (player_pos - 1.0 m × A's facing) — flanks instead.
- When A's attack ends, the next-closest Sleeve becomes active.

This prevents the "all 4 enemies smash you simultaneously" trope
and gives the player something to read. Implemented as a small
`ActiveAttacker` ticket system on the `EnemyManager` keyed by
distance-to-player.

### 5.3 No flee

Sleeves never flee. They die where they stand — fitting the
"empty-headed predator" lore.

---

## 6. Pathfinding

Standard YUKA, biped tuning:

- **Vehicle config**: `maxSpeed = 5.5` (run), `maxForce = 22`,
  `mass = 2`, `boundingRadius = 0.6`.
- **Avoidance**: `ObstacleAvoidanceBehavior` with low priority —
  Sleeves are willing to bonk into things in a panic chase.
- **Slope handling**: `GroundSampler.sampleHeight` per frame.
- **Group separation**: small `SeparationBehavior` weight (0.4) so
  packs don't all stack on the same point — they spread around the
  player naturally.

---

## 7. Combat data (single source of truth)

```ts
// artifacts/arpg-game/src/game/enemies/SleeveDef.ts
export const SLEEVE: EnemyArchetype = {
  key: 'sleeve',
  modelPath: '/models/enemies/sleeve/sleeve.glb',
  animsPath: '/models/enemies/sleeve/sleeve-anims.glb',  // separate clip bundle
  scale: 0.008,
  yOffset: 0,
  forwardAxis: '+z',           // verify at integration
  archetype: 'biped_brute',

  // Stats
  maxHealth: 180,
  damageMultiplier: 1.0,
  expReward: 60,
  tier: 2,

  // Movement
  walkSpeed: 1.7,              // uncanny shamble
  runSpeed: 5.5,
  turnRate: 4.0,
  bigTurnThreshold: 1.57,      // 90° → turn-in-place clip

  // Combat ranges
  alertRange: 14,
  alertHoldTime: 1.5,          // grin telegraph duration
  engageRange: 1.6,
  fleeHpRatio: 0.0,            // never flees
  poiseMax: 80,
  poiseRegenPerSec: 25,

  // Body
  capsule: { axis: 'y', radius: 0.55, length: 1.8, offset: [0, 1.0, 0.0] },

  // Hitboxes — see §3.2
  hitboxes: [...],

  // Moves
  moves: {
    claw: {
      clip: 'sleeve_claw_combo',
      dur: 0.95, cd: 1.4,
      windows: [
        { start: 0.30, end: 0.50, dmg: 28, kb: 5, poise: 30,
          anchor: 'L_wrist_017', shape: 'capsule', radius: 0.30, length: 0.7,
          tag: 'claw' },
        { start: 0.55, end: 0.75, dmg: 28, kb: 5, poise: 30,
          anchor: 'R_wrist', shape: 'capsule', radius: 0.30, length: 0.7,
          tag: 'claw' },
      ],
    },
    bite: {
      clip: 'sleeve_bite',
      dur: 0.85, cd: 3.0,
      windows: [{ start: 0.40, end: 0.65, dmg: 42, kb: 4, poise: 50,
                  anchor: 'jaw_065', shape: 'sphere', radius: 0.35,
                  tag: 'bite' }],
      conditions: { playerBlockingWithin: 0.5 },
    },
    stomp: {
      clip: 'sleeve_stomp',
      dur: 0.80, cd: 5.0,
      windows: [{ start: 0.40, end: 0.55, dmg: 22, kb: 8, poise: 40,
                  anchor: 'R_foot_010', shape: 'cylinder',
                  radius: 0.45, height: 0.2, tag: 'blunt', aoe: true }],
      conditions: { otherSleevesAdjacent: 2 },
    },
  },

  // Animation routing
  anims: {
    idle:        'sleeve_idle',
    idleAmbient: ['sleeve_idle_grin'],
    alert:       'sleeve_alert',
    walk:        'sleeve_walk',
    run:         'sleeve_run',
    turn90Lft:   'sleeve_turn_L',
    turn90Rgt:   'sleeve_turn_R',
    hit:         { light: 'sleeve_hit_light', heavy: 'sleeve_hit_heavy' },
    death:       ['sleeve_death'],
  },

  // Loot
  lootTableId: 'tier2-flesh',
};
```

---

## 8. Integration steps

1. **Inspection pass on `CINEMA_4D_Main`** — add a temporary debug
   route that loads the GLB and lets us scrub the timeline. Decide
   path (A) sliced sub-clips vs (B) Mixamo retarget.
2. **GLB loader extension** — already covered in Cravel/Bear plans.
3. **Mixamo retarget pipeline** (only if path B) — a one-time
   `scripts/retarget-mixamo.ts` that reads a Mixamo `.glb`, remaps
   the bone names per a name-map JSON, and writes out a
   `sleeve-anims.glb`. Reusable for any future humanoid enemy.
4. **`forwardAxis` support** in `EnemyArchetype` — already needed for
   Bear, reuse here.
5. **Active-attacker ticket system** — new
   `EnemyManager.ActiveAttackerSlot` for pack staggering (see §5.2).
   Reusable for any other pack-class enemy.
6. **Head-track during IDLE/ALERT** — small lerp on `head_062`
   rotation toward player. Lives in `EnemyBrain`.
7. **Jaw grin override** — runtime additive on `jaw_065` rotation
   that opens during the `idle_grin` and `bite` windups. Same pattern
   we'll use later for any creature with a jaw bone.
8. **Bestiary entry** — add to `src/data/bestiary.ts` as the project's
   first humanoid horror entry.
9. **Credits line** — add the CC-BY-4.0 attribution to
   `CREDITS.md` and to the in-game credits screen.

---

## 9. Known follow-ups (out of v1 scope)

- **Eye-socket emissive accent** — push the eye holes to true black
  with a soft red rim glow (§2.4).
- **Grin breath VFX** — small particle puff every 1.2 s out of the
  jaw bone during IDLE. Sells "wrong breathing".
- **Sleeve variants** — recolor + minor scale variation for a "Pale",
  "Bloated", and "Withered" sub-family. Same rig, no extra art needed
  beyond a one-time texture pass.
- **Jumpscare reveal** — first time the player sees a Sleeve, the
  `idle_grin` clip plays at full speed with a screen-shake one-shot
  audio sting. Single-trigger flag on the encounter.
- **Sleeve "burst" death** — at 0 HP, ragdoll + small viscera particle
  effect (gated by gore setting).

---

## 10. Quick reference card

```
Sleeve (sleeve) · tier 2 · biped brute / horror swarm
HP 180  ·  Walk 1.7  ·  Run 5.5 m/s  ·  scale 0.008  ·  height ~2.4 m
Body capsule:  vertical r 0.55 × L 1.8
Crit zones:    head ×2.0  ·  open jaw ×3.0 (windup window)
Moves:         Claw 1-2 (28d × 2)  ·  Bite 42d  ·  Stomp 22d (AOE)
Telegraph:     1.5 s alert grin before commit
HP-flee:       never  ·  Pack-stagger active when ≥2 in range
Animations:    1 mystery clip → slice OR Mixamo retarget (v1 plan: retarget)
LICENSE:       CC-BY-4.0 ✅ — shippable with attribution
```

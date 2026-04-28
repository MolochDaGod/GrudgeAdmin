# Stoneform Sleeve — Enemy Design Plan

A planning document for integrating the **Stoneform Sleeve** — a
chunky, low-poly stone-bodied humanoid golem — into Grudge Nexus as
the **armored variant** of the Sleeve family. Slow, heavy, takes
chip damage from light attacks, must be broken down with heavy hits
or staggered with parries.

> **License — clean** ✅
>
> Source: *Rock Monster* by **elarix** on Sketchfab,
> [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/),
> <https://sketchfab.com/3d-models/rock-monster-e8c6a0ce29e142078d63f8871b943953>
>
> Permissive — modification allowed, commercial release allowed,
> attribution required. **Add credit line** to the in-game credits
> screen + `CREDITS.md`:
>
> > "Stoneform Sleeve" model — *Rock Monster* by elarix (Sketchfab),
> > licensed under CC-BY-4.0.

---

## 1. Asset audit (what shipped)

Inspected `attached_assets/rock_monster_1777416040361.glb`.

| Property | Value |
|---|---|
| Format | glTF 2.0 binary (GLB) |
| File size | 4.78 MB (smallest enemy in the project) |
| Meshes | 1 (`Box001_Material #33_0`) |
| Vertices | 3,054 (low-poly chunky shapes — fits the aesthetic) |
| Skin / joints | 1 skin · **71 bones** (3DS Max **Biped** rig) |
| Materials | 1 (2 embedded textures: probably color + normal) |
| Animations | **5 clips** ✅ — `idle`, `walk`, `jump`, `attack`, `Death` |
| Mesh bbox (model units) | X 30 · Y 36 · Z 13 |

### 1.1 Skeleton (71-bone 3DS Max Biped)

Standard Biped naming — universally supported, easily retargetable
in Mixamo, Blender, etc.:

- spine: `Bip001 → Bip001 Pelvis → Bip001 Spine → Spine1 → Spine2 →
  Neck → Head → HeadNub`
- arms: `Spine2 → L/R Clavicle → L/R UpperArm → L/R Forearm →
  L/R Hand → L/R Finger0..4 (with NubL/R per fingertip)`
  - **Five fingers per hand**, but with `Nub` terminal bones — so
    two segments + a nub per finger (15 finger bones per hand).
- legs: `Pelvis → L/R Thigh → L/R Calf → L/R Foot → L/R Toe0 →
  L/R Toe0Nub`
- **No `jaw` bone** — the carved-stone face is a single solid mesh.
  Cannot drive expressions at runtime.

The 3DS Max Biped is the **most common rigged-character format on the
internet**. If we ever want to retarget the Stoneform's animations
onto another asset (or vice versa), it'll Just Work.

### 1.2 Animation library (5 ready-to-use clips)

All clips arrived intact and named:

| Clip | Duration | Channels | Use |
|---|---|---|---|
| `idle` | 1.33 s | 208 | Rest loop, breathing-style sway |
| `walk` | 5.33 s | 211 | Long walk loop (probably 4 footfalls) |
| `jump` | 8.67 s | 211 | Long — likely full **crouch + launch + arc + land** sequence |
| `attack` | 11.33 s | 212 | Long — likely **multi-swing combo** with windup |
| `Death` | 15.33 s | 212 | Includes collapse + extended stillness |

The high channel counts (208–212) confirm **most bones keyed every
frame** — full skeletal animation, not isolated track segments.

**Pleasant surprise**: the `jump` and `attack` clips are unusually
long. In all likelihood they each contain *multiple sub-sequences*
authored as a single timeline (a common 3DS Max workflow). For
example `jump` is probably:
- 0.0 – 1.5 s: crouch / windup
- 1.5 – 3.5 s: launch + arc + apex
- 3.5 – 6.5 s: descent + impact
- 6.5 – 8.7 s: recovery / settle

Same for `attack`. **Slice these into named sub-clips** at
integration time using `THREE.AnimationUtils.subclip()` — gets us
~10 effective animations from the 5 source clips.

### 1.3 Visual character (from concept image)

- Chunky **low-poly stone golem** with sandstone/tan coloring.
- Carved abstract face — **no eyes, no mouth opening** (just facial
  ridges that suggest a closed mouth). Reads as "ancient guardian".
- Chunky shoulder pauldron-shaped rocks (asymmetric — left larger).
- **Cloth sash** draped over the left shoulder, hanging to the
  right hip — green/khaki fabric. The only soft element on the body.
- Hunched, ape-like stance with very long arms reaching toward the
  knees. Reads as "primal".
- One shoulder noticeably larger than the other → asymmetric
  silhouette is great for a "weak-spot on the smaller side" combat
  hook (§3.2).

### 1.4 Why "Stoneform Sleeve" works as a family pairing

Visually they share the **wide-shouldered, hunched, long-armed
silhouette** of the Sleeve, but where the Sleeve is fleshy and frantic,
the Stoneform is **slow, armored, and quiet** (no jaw to grin with).

Lore framing (suggestion): a Sleeve that survived long enough to
calcify — its grin sealed over with stone, its eyes fully buried.
**Tankier, slower, and with damage resistance** but the same family
silhouette so players read both as "Sleeve danger" instantly.

This pairing also lets us share AI scaffolding (§5) and the
biped-brute archetype across both, with stat overrides per variant.

---

## 2. Asset preparation

### 2.1 Format / pipeline

- **Format**: keep `.glb`, route through `AssetManager` GLB loader.
- **Path**: `artifacts/arpg-game/public/models/enemies/stoneform/stoneform.glb`.
- **No separate anims bundle needed** — clips ride with the mesh GLB.

### 2.2 Scale and orientation

Raw bbox extents:

| Axis | Extent | Maps to |
|---|---|---|
| X | 30 | Across shoulders |
| Y | 36 | Top of head to feet |
| Z | 13 | Front-to-back |

**Orientation quirk**: bbox.min.y = -35.97, bbox.max.y = 0. The
**pivot is at the top of the head** and the model extends *downward*.
This is unusual — most rigs put pivot at feet.

Two ways to handle:
- **(A) Trust the auto `footOffsetY`** computed in `AssetManager`. It
  measures the model's lowest mesh Y after scale and adds an offset
  so the feet sit on the ground sample. This is already how Cravel
  handles its quirky pivot.
- **(B) Force `yOffset = scaledHeight`** (explicit translation). Less
  robust if the artist later updates the asset.

**Use (A).** Add a one-line note in the def: `// pivot at head; auto
footOffsetY handles it`.

Target world height: ~**2.6 m** (chunky golem, slightly taller than
Sleeve). Scale = 2.6 / 36 = **0.072** → round to **`scale: 0.072`**.

Forward axis: **inspect at integration**. 3DS Max Biped rigs face
+Y by default in Max, but glTF conversion usually rotates to face
−Z or +Z in three.js. Set `forwardAxis` accordingly.

### 2.3 Material

PBR-ready: roughness should be **high (0.85+)** for matte stone, no
metalness. The asset's natural rocky color reads well under the IBL
already.

```ts
group.traverse(o => {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh) return;
  const m = mesh.material as THREE.MeshStandardMaterial;
  m.envMapIntensity = 0.5;
  m.roughness = 0.92;
  m.metalness = 0.0;
});
```

### 2.4 Cloth sash

The sash is part of the same mesh — no separate cloth-sim is
practical without re-authoring. Two lightweight options:

- **Bake-only**: ship as-is, the sash will move with whatever bones
  it's skinned to (likely the left shoulder + upper arm). Acceptable
  for a static-looking golem.
- **Wind-jiggle additive**: post-v1 polish — apply a tiny per-frame
  noise offset to the sash vertex group via shader. Out of v1 scope.

---

## 3. Colliders & hitboxes

### 3.1 Broad body capsule

Wider than Sleeve — Stoneform is bulkier:

| Property | Value |
|---|---|
| Axis | Y (vertical) |
| Radius | 0.70 m |
| Length | 1.9 m |
| Centre offset | (0, 1.1, 0.0) |

YUKA `boundingRadius = 0.8`.

### 3.2 Per-bone hitboxes

| Bone | Shape | Tag | Damage mult |
|---|---|---|---|
| `Bip001 Head_07` | sphere r 0.30 | `head` (stone) | ×0.6 — armored |
| `Bip001 Spine2_05` | sphere r 0.50 | `chest` (stone) | ×0.4 — heavily armored |
| `Bip001 Spine_03` | sphere r 0.45 | `torso_mid` | ×0.5 |
| `Bip001 Pelvis_02` | sphere r 0.40 | `torso_bot` | ×0.5 |
| `Bip001 L UpperArm_010` (small shoulder) | sphere r 0.30 | **`weak_spot_L`** | ×2.0 ★ |
| `Bip001 R UpperArm_034` (large shoulder) | sphere r 0.40 | `armored_arm` | ×0.4 |
| `Bip001 L Forearm_011` | sphere r 0.20 | `limb` | ×0.7 |
| `Bip001 R Forearm_035` | sphere r 0.25 | `limb` | ×0.7 |
| `Bip001 L Calf_058` / `R Calf_063` | sphere r 0.25 | `limb` | ×0.7 |

**The smaller left shoulder is the weak spot** — it's the asymmetry
in the silhouette, and the design uses it as the punish target. Hit
it three times in a row and it "cracks open" (visual: spawn a
crackle decal + tint the bone group black via per-bone material
modulation), shifting the chest hitbox from ×0.4 → ×1.2 for the rest
of the fight. Players who don't read the silhouette will burn forever
hitting the chest; players who do, kill it cleanly.

### 3.3 Active attack hitboxes

| Move | Bone anchor | Shape | Active window | Damage tag |
|---|---|---|---|---|
| Boulder hammer (overhead) | `Bip001 R Hand_036` | sphere r 0.50 (sweep) | 0.25 – 0.50 s of attack | `blunt` |
| Boulder hammer (combo 2) | `Bip001 L Hand_012` | sphere r 0.50 | 0.55 – 0.80 s of attack | `blunt` |
| Slam jump landing | `Bip001 Pelvis_02` | sphere r 1.4 (radial AOE) | 0.05 s window at jump-impact frame | `blunt` (AOE) |

The `attack` clip is long enough (11.33 s) to contain a 1-2 swing
combo similar to Bear's Maul. Slice it (§4.1) and assign two
windows accordingly.

The `jump` clip's landing frame is the slam — sliced into a separate
`jump_land` sub-clip with a tight AOE window centered on impact.

---

## 4. Animation graph

The 5 shipped clips are sliced into ~9 effective sub-clips.

### 4.1 Sub-clip slicing plan

Names below are tentative and will be locked in after a frame-by-frame
inspection during integration:

| Source clip | Sub-clips (proposed) |
|---|---|
| `idle` (1.33 s) | `idle_loop` (full clip, looped) |
| `walk` (5.33 s) | `walk_loop` (one full cycle ~1.33 s, looped) — sliced to dodge the start/end ramp |
| `jump` (8.67 s) | `jump_windup` (0.0–1.5 s) · `jump_launch` (1.5–3.5 s) · `jump_air` (3.5–5.0 s, looped) · `jump_land` (5.0–6.5 s) · `jump_recover` (6.5–8.7 s) |
| `attack` (11.33 s) | `attack_windup` (0.0–1.0 s) · `attack_strike1` (1.0–2.5 s) · `attack_strike2` (2.5–4.0 s) · `attack_recover` (4.0–6.0 s) — discard 6.0+ if it's settle/idle padding |
| `Death` (15.33 s) | `death_main` (0.0–4.0 s) · `death_settle` (4.0–8.0 s, frozen pose at end clamps) |

The slicing is the **single biggest authoring task** in this plan,
and is well-defined: load the GLB, scrub the timeline visually, mark
boundaries, write the `subclip()` calls.

### 4.2 State graph

```
                ┌──────────────┐
                │  IDLE        │ idle_loop (looped, 0.30s xfade)
                │              │ Slow stone-creak audio every 4 s
                └────┬─────────┘
                     │ player detected within alertRange
                     ▼
                ┌──────────────┐
                │  ALERT       │ first 0.7 s of idle_loop played at 0.5×
                │              │ + head turn lerp toward player.
                │              │ NO grin / vocal — silent menace.
                └────┬─────────┘
                     │ commit
                     ▼
                ┌──────────────┐
                │  PURSUE_WALK │ walk_loop @ 1.4 m/s (very slow)
                │              │ (no run state — Stoneform never runs)
                └────┬─────────┘
                     │ inside attackRange (~2.0 m)
                     ▼
                ┌──────────────┐ on miss → RECOVER (1.0 s)
                │  COMBAT      │ on hit  → continue
                │  picks one:  │
                │   hammer1-2  │ 70% — primary boulder swing
                │   slam-jump  │ 25% — used at distance 4-7 m (closer!)
                │   shove      │ 5%  — used at point-blank vs blocking
                └────┬─────────┘
                     │
                     ▼
                ┌──────────────┐
                │  HIT_REACT   │ NONE while uncracked — Stoneform shrugs off
                │              │ light hits (no flinch). Heavy hits = hit_heavy.
                │              │ When weak-spot cracked, light hits register.
                └──────────────┘
                
                ┌──────────────┐
                │  CRACK       │ one-shot shudder when L-shoulder hits
                │              │ break threshold. Plays jump_recover at
                │              │ 1.5× then forces a new ATTACK.
                └──────────────┘
                
                ┌──────────────┐
                │  DEATH       │ death_main → death_settle clamp.
                │              │ Body fragments persist as cover until
                │              │ encounter ends (visual flair).
                └──────────────┘
```

### 4.3 No turn-in-place clips

The Stoneform doesn't ship dedicated turn clips. Two options:

- **(A) Slow bodily rotation** — just lerp the model rotation at 1.5
  rad/s during PURSUE. Looks fine on a heavy slow creature; the lack
  of leg shuffle reads as "powerful pivot".
- **(B) Borrow Sleeve's turn clips** if we set up Mixamo retarget for
  Sleeve. The Biped rig is compatible — same Mixamo source clip can
  bake to both.

**Use (A) in v1.** Borrow (B) only if it ends up looking janky.

---

## 5. AI behaviors

The Stoneform is a **slow heavy tank** — punishes greedy melee, can
be kited by ranged, telegraphs hard. Designed to **pair with a Sleeve
swarm**: Sleeves push the player into the Stoneform's swing arcs.

### 5.1 State machine

```
IDLE         — stationary or 4 m patrol box at walk speed

ALERT        — silent head-turn telegraph (0.7 s)

PURSUE_WALK  — single locomotion state, 1.4 m/s

COMBAT       — within 2.0 m. Picks:
                - hammer1-2 (70%): default 1-2 boulder swing
                - slam-jump (25%): closing tool from 4-7 m
                - shove (5%): point-blank counter to player block

HIT_REACT_HEAVY — only on heavy poise breaks (poise damage > 50)

CRACK        — one-shot when L-shoulder hits 3 hits OR cumulative
               150 dmg. Sets `armorBroken = true` permanently.

DEATH        — terminal. Body fragments persist 60 s.
```

### 5.2 Damage model

- **Uncracked**: chest ×0.4, head ×0.6, weak shoulder ×2.0,
  other limbs ×0.7. Most hits will chip-damage at ~30% effectiveness.
- **Cracked**: chest jumps to ×1.2, head to ×1.5. Stoneform
  effectively becomes ~3× more vulnerable. The whole fight hinges on
  the player figuring out the silhouette puzzle.
- **Stagger threshold**: 50 poise damage. Default Sleeve attack does
  30 poise, so a Stoneform tanks two consecutive hits before flinching.
  Player heavy attacks pass the threshold in one hit — incentivizing
  heavy weapons.

### 5.3 Combo lock with Sleeve packs

Stoneform never enters the pack-stagger system that Sleeves use
(§Sleeve plan §5.2). It always swings on its own cooldown — making
it a constant pressure source while Sleeves take turns. This creates
the intended "swarm + anchor" encounter shape.

### 5.4 No flee, no rage

Stoneforms are constant — same speed, same priorities at 100% HP and
1% HP. They don't enrage on low health (their gimmick is the crack
state, not a low-HP buff).

---

## 6. Pathfinding

Standard YUKA, very heavy tuning:

- **Vehicle config**: `maxSpeed = 1.4`, `maxForce = 40` (high inertia
  feels right), `mass = 8`, `boundingRadius = 0.8`.
- **Slope handling**: `GroundSampler.sampleHeight` per frame.
- **Avoidance**: low priority — Stoneform plows through small props.
  In a future destructible-prop pass it could literally crush them.
- **Slam-jump motion**: not driven by YUKA — when entering slam-jump,
  the EnemyManager **switches off YUKA** for the clip duration and
  uses a script-driven ballistic root motion (parabolic arc to a
  target XZ position computed from the player's current XZ + 0.4 s
  velocity prediction). Resume YUKA on landing. Generic — same
  pattern as the Cravel pounce.

---

## 7. Combat data (single source of truth)

```ts
// artifacts/arpg-game/src/game/enemies/StoneformDef.ts
export const STONEFORM: EnemyArchetype = {
  key: 'stoneform',
  modelPath: '/models/enemies/stoneform/stoneform.glb',
  scale: 0.072,
  yOffset: 0,                  // auto footOffsetY handles top-pivot
  forwardAxis: '+z',           // verify at integration
  archetype: 'biped_tank',
  family: 'sleeve',            // shares lore/UI grouping with Sleeve

  // Stats
  maxHealth: 420,
  damageMultiplier: 1.0,
  expReward: 110,
  tier: 3,

  // Movement
  walkSpeed: 1.4,              // very slow
  runSpeed: 1.4,               // never runs
  turnRate: 1.5,
  bigTurnThreshold: Infinity,  // no turn-in-place clips, just rotate

  // Combat ranges
  alertRange: 16,
  alertHoldTime: 0.7,
  engageRange: 2.0,
  fleeHpRatio: 0.0,
  poiseMax: 200,
  poiseRegenPerSec: 50,
  staggerPoiseThreshold: 50,

  // Body
  capsule: { axis: 'y', radius: 0.70, length: 1.9, offset: [0, 1.1, 0.0] },

  // Armor / weak-spot system
  armor: {
    default: 0.4,              // base damage multiplier when uncracked
    weakSpotBone: 'Bip001 L UpperArm_010',
    crackThresholdHits: 3,
    crackThresholdDamage: 150,
    crackedMultipliers: { chest: 1.2, head: 1.5 },
  },

  // Hitboxes — see §3.2
  hitboxes: [...],

  // Moves
  moves: {
    hammer: {
      clip: 'attack_strike1',
      followupClip: 'attack_strike2',
      dur: 1.40, cd: 2.5,
      windows: [
        { start: 0.25, end: 0.50, dmg: 55, kb: 10, poise: 80,
          anchor: 'Bip001 R Hand_036', shape: 'sphere', radius: 0.50,
          tag: 'blunt' },
        { start: 0.55, end: 0.80, dmg: 55, kb: 10, poise: 80,
          anchor: 'Bip001 L Hand_012', shape: 'sphere', radius: 0.50,
          tag: 'blunt' },
      ],
    },
    slamJump: {
      script: 'ballistic_pursuit',
      clipChain: ['jump_windup', 'jump_launch', 'jump_air', 'jump_land', 'jump_recover'],
      dur: 4.5, cd: 8.0,
      windows: [{ start: 3.45, end: 3.50, dmg: 70, kb: 18, poise: 120,
                  anchor: 'Bip001 Pelvis_02', shape: 'sphere', radius: 1.4,
                  tag: 'blunt', aoe: true }],
      conditions: { distance: [4, 7] },
    },
    shove: {
      clip: 'attack_strike1',  // reuse strike1 at 1.3× speed
      timeScale: 1.3,
      dur: 0.85, cd: 4.0,
      windows: [{ start: 0.30, end: 0.55, dmg: 25, kb: 25, poise: 60,
                  anchor: 'Bip001 R Hand_036', shape: 'sphere', radius: 0.45,
                  tag: 'blunt' }],
      conditions: { playerBlockingWithin: 0.5 },
    },
  },

  // Animation routing
  anims: {
    idle:        'idle_loop',
    walk:        'walk_loop',
    run:         'walk_loop',     // never runs
    hit:         { light: null, heavy: 'jump_recover' /* reused */ },
    death:       ['death_main'],
    crack:       'jump_recover',  // reused at 1.5× speed
  },

  // Loot
  lootTableId: 'tier3-stone',
};
```

---

## 8. Integration steps

1. **Sub-clip slicing** — load GLB in a debug route, scrub each
   source clip, lock down sub-clip frame ranges. Apply `subclip()`
   calls in `AssetManager` post-load.
2. **GLB loader extension** — already covered.
3. **`forwardAxis` support** — already needed for Bear/Sleeve, reuse.
4. **Auto `footOffsetY`** — already exists, just verify it handles
   the top-pivot quirk correctly.
5. **Weak-spot / crack system** — new `EnemyArmor` module that
   tracks per-bone hit accumulation and toggles the chest/head
   multipliers when threshold reached. Reusable for any future
   armored creature.
6. **Crack VFX** — small particle puff + tint on the L-shoulder bone
   group when crack triggers. Half-day of work; could ship as a stub
   tint-only in v1 and add particles in v2.
7. **Ballistic-pursuit script** — same pattern as Cravel's pounce
   and Crocodile's lunge. Generic component.
8. **Bestiary entry** — add to `src/data/bestiary.ts`, group under
   the same "Sleeve" family entry as the Sleeve.
9. **Credits line** — add CC-BY-4.0 attribution to `CREDITS.md` and
   the in-game credits screen.

---

## 9. Known follow-ups (out of v1 scope)

- **Cloth sash wind-jiggle** — shader-driven noise offset on the sash
  vertex group (§2.4).
- **Sandstone variant** — recolor for desert biome. Same rig, swap
  texture only.
- **Crack-state crumble VFX** — when killed in cracked state, body
  shatters into rocky chunks instead of collapsing. Otherwise body
  collapses intact. Adds visual reward for solving the silhouette.
- **Stoneform mini-boss variant** — 2× scale, double HP, gains a
  ground-pound shockwave move. Late-game encounter.
- **Awakening intro** — first-encounter cinematic where the
  Stoneform "uncurls" from a rock pile (re-uses death clip in
  reverse + reverse-time). Single-trigger flag per encounter.

---

## 10. Quick reference card

```
Stoneform Sleeve (stoneform) · tier 3 · biped tank / armored
HP 420  ·  Walk 1.4 m/s  ·  scale 0.072  ·  height ~2.6 m
Body capsule:  vertical r 0.70 × L 1.9
Damage model:  uncracked chest ×0.4, head ×0.6, weak L-shoulder ×2.0
               cracked  → chest ×1.2, head ×1.5 (after 3 hits / 150 dmg
               on weak shoulder)
Moves:         Hammer 1-2 (55d × 2 boulder swings)  ·  Slam-jump 70d AOE
               Shove 25d (block-counter)
Telegraph:     0.7 s silent head-turn alert  ·  long windup on every swing
HP-flee:       never  ·  Pairs with Sleeve packs as the "anchor"
Animations:    5 source clips → ~9 sliced sub-clips
LICENSE:       CC-BY-4.0 ✅ — shippable with attribution
```

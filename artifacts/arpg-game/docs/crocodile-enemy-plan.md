# Crocodile — Enemy Design Plan

A planning document for integrating the **Crocodile** (Nile Crocodile)
into Grudge Nexus as a water-ambush enemy. Covers asset preparation,
colliders, animation graph, AI, pathfinding, and combat moveset.

> **⚠️ Licensing — read first**
> Source: *Nile Crocodile Swimming* by **Monster** on Sketchfab,
> [CC-BY-NC-ND-4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/),
> <https://sketchfab.com/3d-models/nile-crocodile-swimming-8bdc3a1551fb4d9d9a58e56b9385bd22>
>
> This license has two clauses that affect a commercial game:
> 1. **NC = Non-Commercial.** Cannot ship in a paid game or a free
>    game with monetization (ads, IAP).
> 2. **ND = No Derivatives.** Strictly read, we cannot modify the model
>    (no rescaling, no rig changes, no texture re-bake, no clipping
>    to a new submesh, no procedural animation that "transforms" the
>    work). In-engine display *as-is* is the safest interpretation.
>
> **Recommendation:** treat this asset as a placeholder for a
> playable prototype only. Before any release, replace with a
> CC0 / CC-BY / commissioned crocodile (e.g. Quaternius animal pack,
> KayKit, or a Mixamo equivalent). The *design* in this document is
> portable to any croc model — only file paths change.

---

## 1. Asset audit (what shipped)

Inspected `attached_assets/nile_crocodile_swimming_1777413055087.glb`.

| Property | Value |
|---|---|
| Format | glTF 2.0 binary (GLB) |
| File size | 17.1 MB |
| Meshes | 17 (1 body + teethUpper + teethLower + 2 eyes + 12 nail meshes) |
| Total skins | 32 (main rig 79 joints, others are tiny per-nail skins) |
| Vertices (body) | 10,656 |
| Materials | 1 (`crocodile_v01body_blinn` — Maya Blinn, **not PBR**) |
| Textures | 3 embedded |
| Animations | **1** clip — `Swim` (5.00 s, 632 channels) |
| Mesh bbox (model units) | X 2.76 · Y 1.30 · Z 10.15 |

### 1.1 Skeleton highlights (main 79-bone skin)

Maya-style namespaced bone names (`crocodile_v01:`):

- spine: `Root_00 → backRump → Spine1 → Chest → frontRump → Neck → Neck1 → Head → Jaw`
- 7-segment tail: `Tail0 → … → Tail6`
- 4 legs each with 4 toe-chains of 3-4 phalanges (very high detail)
- separate eye/eyelid bones (4 lid bones, 2 eyeballs)
- **fat-roll bones** for the throat & belly: `neckFatMid`, `neckFatSide`,
  `fatSide1/2/3`, `fatMid1/2` — useful for jiggle/breath VFX
- the 12 separate "nail" submeshes each ride their own 3–4-bone sub-rig
  rather than being skinned into the main mesh — **deal with this in
  load-time culling (§2.3)**

### 1.2 The animation problem

**One clip, period.** `Swim` is a continuous 5-second loop of the body
swaying with all four legs paddling in sync — *not* the alternating
gait used for walking on land. There is no:

- walk, run, or trot (land locomotion)
- bite, lunge, or snap (any attack)
- death (collapse / roll)
- hit-react (flinch)
- idle (a true motionless or breathing-only pose)
- turn (rotate in place)

Only two ethical paths exist under the ND license:

- **A — Water-only ambush enemy** (recommended): the croc *only*
  appears in water bodies, where the existing `Swim` clip is the
  correct gait. Attacks become a "lunge from underwater" handled by
  in-game scripted motion + a single bite VFX flash (no new bone
  animation needed). Death plays the swim clip at 0× speed while the
  body rotates belly-up via root rotation (no rig modification).
- **B — Replace the model** with a properly-licensed crocodile that
  includes a full clip set. This is the only path to a land-roaming
  croc and the only path to any commercial release.

This plan ships **path A** in v1 and lists path B as the go-to-market
follow-up.

---

## 2. Asset preparation

### 2.1 Format / pipeline

- **Format**: keep as `.glb`, route through `AssetManager` with the
  same GLB loader added for Cravel (see Cravel plan §2.1).
- **Path**: copy to
  `artifacts/arpg-game/public/models/enemies/crocodile/crocodile.glb`.
- **Size optimization**: at 17.1 MB this is the largest enemy in the
  project. The 12 separate "nail" submeshes plus per-nail skins are
  responsible for most of the geometry overhead.
  - **Cannot remerge** them into the main body (would be a derivative
    work). Just toggle `frustumCulled = true` (default), and accept
    the per-frame overhead. They're small enough to be culled at 30 m
    with `Cravel`-class radius.

### 2.2 Material upgrade

The asset uses a **Blinn** material — a Maya legacy shader that GLTF
ships as a non-PBR `MeshBasicMaterial`-equivalent. Under the project's
PMREM environment it reads flat and unlit.

Under ND, we should *not* swap the material wholesale. We *can*,
without modifying the asset, post-process the material at load time
using a "wrapper" approach:

```ts
group.traverse(o => {
  if ((o as THREE.Mesh).isMesh) {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
    // Tweak properties of the existing material — this is render-time
    // config, not modification of the source asset.
    m.envMapIntensity = 0.4;
    m.roughness = 0.85;
    m.metalness = 0.0;
  }
});
```

If the runtime material isn't `MeshStandardMaterial`, fall back to
adjusting the `envMap` and `lightMapIntensity` on whatever ships.

### 2.3 Scale and orientation

Raw extents in model units:

| Axis | Extent | Maps to |
|---|---|---|
| X | 2.76 | Width across (body + leg fans) |
| Y | 1.30 | Floor to back ridge |
| Z | 10.15 | nose to tail tip |

That is **already real-world Nile-crocodile scale (≈ 10 m total)**. No
rescaling required, which conveniently sidesteps the ND clause.

| Setting | Value |
|---|---|
| `scale` | `1.0` (no rescale — ND-safe) |
| `yOffset` | `0` (auto-computed `footOffsetY` will plant belly on ground/water) |

Orientation: forward is **-Z** (head at minimum Z). Matches Three.js
convention. No rotation needed.

### 2.4 Collision with the project's terrain / water system

Cravel and existing humanoids walk on the terrain via
`GroundSampler.sampleHeight`. Crocodile uses water surface instead.
Add a `swimHeight: number` field on the def — the croc's body Y is
clamped to `waterLevel - 0.1` (just barely submerged, dorsal ridge
visible). When ambushing it briefly emerges to `waterLevel + 0.4`.

If the project doesn't yet have water bodies:
- **v1 stub**: a designer-placed circular "water zone" volume (radius
  + center). The croc respawns inside the zone if it tries to leave.
  Plays nicely with the existing arena layout.
- **v2 (post-water-system)**: read from world's actual `WaterRegion`
  list once that subsystem lands.

---

## 3. Colliders & hitboxes

### 3.1 Broad body capsule

Crocodile is even longer than Cravel — body + tail makes a single
capsule a poor fit. Use a **two-capsule "torso + tail"** rig:

| Capsule | Local axis | Radius | Length | Centre (local) |
|---|---|---|---|---|
| Torso | Z | 0.55 m | 2.4 m | (0, 0.4, -0.6) |
| Tail | Z (tilted -10° down) | 0.30 m | 3.6 m | (0, 0.35, 2.2) |

The torso capsule drives YUKA / projectile collision. The tail capsule
exists only to receive bullet hits and also sweeps as a damage volume
during the tail-swat attack.

### 3.2 Per-bone hitboxes (combat zones)

| Bone | Shape | Tag | Crit mult |
|---|---|---|---|
| `crocodile_v01:Head_059` | sphere r 0.35 | `head` | ×1.6 |
| `crocodile_v01:Jaw_060` | sphere r 0.30 | `jaw` | ×2.5 (open-mouth window) |
| `crocodile_v01:Chest_032` | sphere r 0.55 | `torso_top` | ×1.0 |
| `crocodile_v01:Spine1_031` | sphere r 0.50 | `torso_mid` | ×1.0 |
| `crocodile_v01:backRump_01` | sphere r 0.45 | `torso_bot` | ×1.0 |
| `crocodile_v01:Tail0..3_*` | spheres r 0.30 | `tail_thick` | ×0.8 |
| `crocodile_v01:Tail4..6_*` | spheres r 0.18 | `tail_thin` | ×0.4 |
| `crocodile_v01:frontHip_034` | sphere r 0.20 | `limb` | ×0.6 |
| `crocodile_v01:backHip_02` | sphere r 0.20 | `limb` | ×0.6 |

**Armoured top, soft underside.** Dorsal hits (incoming dot-product
with `+Y` > 0.3) get a flat **0.4× damage multiplier**. Ventral hits
on `torso_*` get **1.5×**. This is what makes crocodiles feel right —
players learn to wait for it to roll or to flank around.

### 3.3 Active attack hitboxes

| Move | Bone anchor | Shape | Active window | Damage tag |
|---|---|---|---|---|
| Lunge bite | `crocodile_v01:Jaw_060` | sphere r 0.5 (sweep) | scripted 0.20–0.55 s of LUNGE state | `bite` |
| Tail swat | `crocodile_v01:Tail3_027` | capsule r 0.4 × len 1.5 | scripted 0.40–0.80 s of TAIL state | `blunt` |
| Death roll | `crocodile_v01:Jaw_060` (held on player) | sphere r 0.4 (DOT) | scripted 1.5 s after grab | `bleed` |

Because the rig has no attack clips, all three windows are **scripted**
— the EnemyManager animates the **root + jaw via Three.js** rather
than via the `Swim` mixer. Specifically:

- During LUNGE: lerp root forward 1.4 m over 0.55 s, lerp `Jaw_060`
  rotation 0 → 0.9 rad open over 0.20 s, hold open 0.15 s, close over
  0.20 s.
- During TAIL: lerp root yaw ±0.6 rad over 0.6 s; tail bones rely on
  the existing `Swim` clip for sway, played at 1.5× speed.

This is *not* a derivative because the `Swim` clip is unmodified —
we are pose-blending root transforms in script, which the ND clause
does not restrict.

---

## 4. Animation graph

The state machine has only one mixer-driven clip; the rest is
script-driven.

```
                ┌──────────┐
                │  SWIM    │ Swim clip, looped (the only mixer clip)
                │  (5.00s) │
                └────┬─────┘
                     │
                     │ all states play Swim looped underneath at:
                     │   IDLE    : 0.4× speed
                     │   STALK   : 0.7× speed
                     │   PURSUIT : 1.4× speed
                     │   LUNGE   : 1.0× speed (mostly hidden by script)
                     │   TAIL    : 1.6× speed
                     │   ROLL    : 1.0× speed (root twist dominates)
                     │   DEATH   : 0.0× speed (mixer paused)
                     ▼
              script-driven root motion + jaw transform
              overrides position & rotation per state.
```

The `mixer.timeScale` change between states is allowed — that's a
playback parameter, not a content modification.

### 4.1 Death

No death clip exists. Death plays as: pause mixer, lerp root rotation
to roll belly-up over 1.5 s, sink into water surface over an
additional 1.5 s (Y -= 0.6 m), then despawn. No bone-level edits.

### 4.2 Hit-react

No hit clip. On damage, briefly multiply `mixer.timeScale` by 0.0 for
0.1 s ("freeze frame"), then resume. Spawn a red-tint flash on the
material via `material.emissive` lerp (allowed — runtime material
state). Skip the visible flinch.

---

## 5. AI behaviors

The crocodile is a **water ambush predator**. State machine:

```
IDLE        — drifts in water zone, surface barely visible
            — Swim clip 0.4×, root drifts in slow figure-8
            
STALK       — player entered water OR walks within 6 m of water edge
            — submerges fully (Y -= 0.5), Swim 0.7×, points snout at
              player. NO surface ripple yet.
            
SURFACE     — held 1.0 s before LUNGE: snout breaches water,
              head swivels to player. Audio: low hiss. This is the
              telegraph window — player can hear & react.
            
LUNGE       — script-driven 0.55 s forward lunge with jaw open
              (see §3.3). On hit → ROLL. On miss → TAIL or RETREAT.
            
ROLL        — hit landed: lock to player, spin root ±2.5 rad twice
              over 1.5 s, applying bleed DoT each tick. Player can
              break free with a "mash" QTE (count A-presses against a
              threshold tied to player.strength).
            
TAIL        — used at melee range when player is to the side.
              Script-driven yaw sweep, see §3.3.
            
RETREAT     — after a missed lunge OR HP < 50%, swim away from player
              for 3 s before re-entering STALK. Croc never flees
              entirely — it's apex.
            
DEATH       — terminal, see §4.1.
```

### 5.1 Aggro triggers

- Player enters defined `WaterRegion` → STALK immediately.
- Player walks within `landAlertRange = 6 m` of the water edge → STALK.
- Player line-of-sight to croc head ≥ 1.5 s while STALK → SURFACE.

### 5.2 LUNGE selection

Conditions to enter LUNGE from SURFACE:
- player within `lungeRange = 4 m` (croc snout to player capsule)
- player has not blocked or rolled in last 0.4 s (prediction window)
- LUNGE cooldown ≥ 0 (5 s)

If conditions fail, croc submerges back to STALK.

### 5.3 Player counter-play

- **Telegraph**: SURFACE always lasts 1.0 s before LUNGE. Audio +
  visual ripple. Designer-tunable `surfaceTelegraph` field.
- **Underbelly**: 1.5× damage on ventral hits (visible only during
  ROLL or LUNGE-airtime). Pushes the player toward "wait for the
  attack, punish the recovery".
- **Roll escape**: mash-to-break is a strength check. Players with
  higher Strength stat break free faster — gives the stat purpose
  here.

---

## 6. Pathfinding

The crocodile is the project's **first water-bound entity**, so it
needs new infrastructure. Reuse YUKA but constrain to a `WaterRegion`:

- **Vehicle config**: `maxSpeed = 4.5` (water), `maxForce = 18`,
  `mass = 4`, `boundingRadius = 1.4` (largest enemy so far).
- **Custom region clamp**: each frame, after YUKA integration, project
  the vehicle position onto the nearest water region polygon (closest
  point on convex hull). Outside water, croc cannot exist. This is a
  ~10-line custom step, not a new behavior class.
- **Behaviors used**: existing `WanderBehavior` (idle drift),
  `PursuitBehavior` (STALK/PURSUIT), `FleeBehavior` (RETREAT). No
  new YUKA behaviors required.
- **Land traversal**: not supported. If a player kites along the water
  edge, the croc tracks them but doesn't follow onto land — instead
  it submerges (back to STALK) and waits for the player to re-enter
  the water-influence zone.

---

## 7. Combat data (single source of truth)

```ts
// artifacts/arpg-game/src/game/enemies/CrocodileDef.ts
export const CROCODILE: EnemyArchetype = {
  key: 'crocodile',
  modelPath: '/models/enemies/crocodile/crocodile.glb',
  scale: 1.0,
  yOffset: 0,
  archetype: 'water_ambush',

  // Stats
  maxHealth: 320,
  damageMultiplier: 1.0,
  expReward: 90,
  tier: 3,

  // Movement
  swimSpeed: 4.5,
  lungeSpeed: 11.0,        // script-driven, not YUKA
  surfaceTelegraph: 1.0,
  turnRate: 2.5,

  // Combat ranges
  alertRange: 18,
  lungeRange: 4.0,
  landAlertRange: 6.0,
  fleeHpRatio: 0.0,
  surfaceHoldTime: 1.0,

  // Body — two-capsule torso + tail
  body: {
    capsules: [
      { axis: 'z', radius: 0.55, length: 2.4, offset: [0, 0.4, -0.6] },
      { axis: 'z', radius: 0.30, length: 3.6, offset: [0, 0.35, 2.2],
        tiltDegrees: -10 },
    ],
    armoured: { up: 0.4, down: 1.5 }, // dot-against-+Y multipliers
  },

  // Hitboxes — see §3.2
  hitboxes: [...],

  // Moves — script-driven, not animation-driven
  moves: {
    lunge: {
      script: 'lunge',
      duration: 0.55, cd: 5.0,
      windows: [{ start: 0.20, end: 0.55, dmg: 55,
                  kb: 4, poise: 80, anchor: 'crocodile_v01:Jaw_060',
                  shape: 'sphere', radius: 0.5, tag: 'bite' }],
    },
    tail: {
      script: 'tail',
      duration: 0.80, cd: 4.0,
      windows: [{ start: 0.40, end: 0.80, dmg: 30,
                  kb: 12, poise: 60, anchor: 'crocodile_v01:Tail3_027',
                  shape: 'capsule', radius: 0.4, length: 1.5,
                  tag: 'blunt' }],
    },
    roll: {
      script: 'roll',
      duration: 1.50, cd: 0,           // only after successful lunge
      windows: [{ start: 0.0, end: 1.5, dmg: 12, dmgInterval: 0.25,
                  kb: 0, poise: 0, anchor: 'crocodile_v01:Jaw_060',
                  shape: 'sphere', radius: 0.4, tag: 'bleed',
                  grab: true /* locks player to the bone until break */ }],
      breakChecks: { stat: 'strength', threshold: 80, perPress: 12 },
    },
  },

  // Animation routing
  anims: {
    idle:  'Swim',  // played at 0.4×
    move:  'Swim',  // played at 1.4×
    death: null,    // script-driven
    hit:   null,    // script-driven flash only
  },

  // Region
  requires: { region: 'water' },

  // Loot
  lootTableId: 'tier3-reptile',
};
```

---

## 8. Integration steps

Most steps overlap with the Cravel plan (§8 there). Crocodile-specific
steps:

1. **WaterRegion subsystem** — designer-placed circular volumes,
   `WaterRegionManager.contains(point)` and `clampToShoreline(point)`.
   Only blocker for v1.
2. **GLB loader extension** — already covered by the Cravel plan's
   step 2.
3. **`EnemyArchetype` extension** — add `archetype: 'water_ambush'`,
   `swimSpeed`, `surfaceTelegraph`, `requires.region`, plus the
   `body.capsules[]` (multi-capsule body, also useful for other
   long-bodied creatures).
4. **Script-driven attack runner** — new
   `ScriptedAttackRunner` that interpolates root + named-bone
   transforms over a duration. Generic — Cravel pounce can use it too.
5. **Grab / mash mechanic** — new `EnemyGrab` system (locks player
   transform to a bone, listens for input mash, exits on break or
   timeout). Reusable for any future grab attack.
6. **Material wrapper** — runtime tweak of envMap intensity, doesn't
   modify source asset.
7. **Bestiary entry** — add to `src/data/bestiary.ts`.
8. **Spawn balancing** — gate crocodile behind any wave that has a
   water region in its arena. Possibly a "swamp" biome variant.

---

## 9. Known follow-ups (out of v1 scope)

- **Replace the model** with a properly-licensed crocodile that
  includes walk, bite, death, hit-react clips. *The only path to a
  shippable game.*
- **Land traversal** — once a non-ND model is available, add the
  belly-crawl gait and let crocs ambush from riverbanks too.
- **Group hunt** — pack of 2-3 crocs surrounding a single player
  in water. Needs the same coordination hook as Cravel's pack.
- **Underwater POV** — when player is grabbed, briefly tint screen
  green/murky to sell the drag.

---

## 10. Quick reference card

```
Crocodile (crocodile) · tier 3 · water ambush
HP 320  ·  Swim 4.5 m/s  ·  Lunge 11 m/s  ·  scale 1.0 (real-world ~10m)
Body: two capsules (torso + tail), armoured dorsal × 0.4, soft belly × 1.5
Crits: head ×1.6, open jaw ×2.5
Moves: Lunge 55d (bite) · Tail 30d (blunt) · Death-Roll 12d/tick (bleed grab)
Telegraph: 1.0 s surface breach before lunge
Region:    water-only — never roams onto land
HP-flee:   never
Animations: 1 clip (Swim) — death/hit/attacks all script-driven
LICENSE:   CC-BY-NC-ND — placeholder asset, NOT for release
```

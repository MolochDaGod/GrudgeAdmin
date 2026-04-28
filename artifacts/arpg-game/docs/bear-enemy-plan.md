# Bear — Enemy Design Plan

A planning document for integrating the **Black Bear** into Grudge
Nexus as a heavy land bruiser. Covers asset preparation, colliders,
animation graph, AI, pathfinding, and combat moveset.

> **⚠️ Licensing — read first**
>
> Source: *Black Bear from COTW game* by **Game-animal ripper** on
> Sketchfab,
> [CC-BY-NC-4.0](https://creativecommons.org/licenses/by-nc/4.0/),
> <https://sketchfab.com/3d-models/black-bear-from-cotw-game-231164fb7ef44de8a529b5d12a324a33>
>
> The uploader's own user name (**"game-ripper"**) and the model title
> ("from COTW game") make explicit that this is **a ripped asset from
> *theHunter: Call of the Wild*** (Avalanche Studios / Expansive
> Worlds). The Sketchfab CC-BY-NC license is granted by the ripper,
> who **does not own the IP**. The actual rights holder has not
> licensed this work for redistribution under CC.
>
> **Implications:**
> - Ineligible for any commercial release. Even a free release with a
>   donate page is risky.
> - DMCA takedown risk on Sketchfab and on any host the GLB lives on.
> - Steam/Epic submission would almost certainly be flagged in IP
>   review.
> - Even prototype use should keep the file on developer machines
>   only — *do not* check the GLB into the public repo.
>
> **Recommendation:** treat this as a **design fixture only** — use
> the asset to validate the AI/combat plan locally, but ship with a
> properly-licensed bear (Quaternius animal pack, KayKit, Mixamo
> "BearAttack" rig, or a commissioned model). The 81-clip motion
> library described below is what makes this useful as a fixture —
> the design ports cleanly to any other quadruped bear rig.

---

## 1. Asset audit (what shipped)

Inspected `attached_assets/black_bear_from_cotw_game_1777413077406.glb`.

| Property | Value |
|---|---|
| Format | glTF 2.0 binary (GLB) |
| File size | 31.1 MB |
| Meshes | 1 (`Object_0`) — clean single mesh, no submesh chaff |
| Vertices | 16,034 |
| Skin / joints | 1 skin · 110 bones |
| Animations | **81 clips** — full COTW motion library |
| Mesh bbox (model units) | X 0.81 · Y 1.33 · Z 2.34 |

This is, by a wide margin, the most animation-rich enemy asset in the
project. It already includes everything Cravel and Crocodile had to
fake.

### 1.1 Skeleton (110 bones — production game rig)

Standard Maya humanoid + IK-target additions:

- core: `Hips → Spine → Spine1 → Spine2 → Spine3 → Spine4 →
  Neck01 → Neck02 → Neck03 → Head` + `fJaw`
- 3-segment tail: `Tail01 → Tail02 → Tail03`
- four legs with proper IK target joints already baked:
  - `LeftShoulder01/02 → LeftArm → LeftForeArm` (front)
  - `LeftPelvis → LeftUpLeg → LeftLeg → LeftFoot → LeftToeBase`
  - mirrored Right
- pre-built foot IK helpers:
  `l/r_BackLeg_FootIKTargetSHJnt`, `l/r_FrontLeg_FootIKTargetSHJnt`
  → already meant for foot-planting on uneven ground
- per-finger toe bones:
  `LeftFootThumb1`, `LeftFootIndex1`, `LeftFootMiddle1` etc. —
  individual claw articulation if we want it later

### 1.2 Animation library (81 clips — full set)

Grouped by use-case below. Durations are the GLB-reported max sampler
times in seconds.

**Locomotion (loops + transitions)**

| Clip | Dur | Use |
|---|---|---|
| `bear_walk_fwd` (in `black_bear_walk_fwd`) | 1.63 | Patrol walk |
| `bear_walk_bank_lft/rgt` | 1.63 | Walking turn additive |
| `bear_canter_fwd_01` | 0.63 | Approach trot |
| `bear_run_fwd_01` | 0.47 | Charge / pursue |
| `bear_run_fwd_bank_lft/rgt_01` | 0.47 | Banking sprint |

**Locomotion transitions (start/stop/turn-into-walk)**

`bear_idle_pose_01_to_walk_fwd` (0.83), `…_to_trot_fwd` (0.77),
`…_to_canter_fwd` (0.43), and the symmetric "to-idle" ones —
all already authored. We can string these into a real start/stop graph.

**Turn-in-place clips**

| Clip | Dur |
|---|---|
| `bear_turn_lft_90_01` | 1.03 |
| `bear_turn_rgt_90_01` | 1.03 |
| `bear_turn_lft_180_01` | 1.53 |
| `bear_turn_rgt_180_01` | 1.53 |

Plus `…_to_walk_fwd_01` variants for chaining a turn into a walk.
Genuinely rare to find this in a CC asset — eliminates the
common "enemy snaps facing instantly" jank.

**Attacks (one explicit attack)**

| Clip | Dur | Use |
|---|---|---|
| `bear_attack_01` | 0.90 | Two-paw maul / swipe |

Only one attack clip (vs. Cravel's three). We can extract a "second"
attack as a variant — e.g. play `bear_attack_01` mirrored or at 0.85×
speed for a "left-handed" swipe — without modifying the source clip.

**Hit reactions (directional!)**

| Clip | Dur | Use |
|---|---|---|
| `bear_hit_alerted_chest_front_01` | 1.37 | Light flinch, front |
| `bear_hit_alerted_chest_back_01` | 1.37 | Light flinch, back |
| `bear_hit_alerted_chest_lft_01` | 1.43 | Light flinch, side |
| `bear_hit_chest_front_01` | 2.03 | Heavy stagger, front |
| `bear_hit_chest_back_01` | 2.03 | Heavy stagger, back |
| `bear_hit_chest_lft_01` | 1.03 | Heavy stagger, side |

**Death reactions (also directional)**

| Clip | Dur |
|---|---|
| `bear_dead_reaction_lft_01/02` | 2.03 |
| `bear_dead_reaction_rgt_01/02` | 2.03 |

Two variants per side → randomize per kill, never repeats verbatim.

**Idles & variants (ambient flavour)**

`bear_idle_static_pose_01` (loop base), `bear_idle_bark_01` (1.97),
`bear_idle_alerted_bark_01` (2.30), `bear_idle_smell_01/02` (3.70),
`bear_idle_eat_01/02/03` (3.20), `bear_idle_stand_oneoff_01/02/03`
(5.37–6.03 — these are the **rear-up roar** poses, perfect for the
boss reveal).

**Jumps (4-way!)**

| Clip | Dur | Use |
|---|---|---|
| `bear_low_pose_to_jump_fwd_01` | 0.67 | Forward leap |
| `…_jump_45_lft/rgt` | 0.67 | 45° leap left/right |
| `…_jump_135_lft/rgt` | 0.67 | 135° leap left/right (lateral lunge) |

Five jump directions — enables a real dodge-pursuit arsenal.

**Injured locomotion**

Walk / run variants for injured front-left, front-right, back-left,
back-right, and body. We can switch to these once HP < 30% to sell
"wounded animal".

### 1.3 What this changes vs. Cravel & Crocodile

Bear's animation set is so complete that **most of the procedural /
script-driven hacks in the previous two plans become unnecessary**:

- Real walk / run / canter clips → no procedural quadruped locomotion.
- Real turn clips → no instant-snap rotation.
- Directional hit reactions → real reactive feedback per damage angle.
- Directional deaths → kills feel cinematic.
- Real attack with windup → tunable real damage windows.
- Five jump directions → reusable for dodges *and* lunges.

The bear is ready to be the project's **best-feeling enemy by far**.

---

## 2. Asset preparation

### 2.1 Format / pipeline

- **Format**: keep `.glb`. Same loader added for Cravel + Crocodile.
- **Path**: copy to
  `artifacts/arpg-game/public/models/enemies/bear/bear.glb`.
- **File size**: 31 MB is large for a single enemy. Most of that is
  animation data (81 clips × ~300 channels). Mitigations:
  - **Split clip groups** by intent (locomotion / attack / hit /
    death / idle / transitions). Save 5 sub-GLBs containing only the
    animation tracks bound to a shared skeleton hash, lazy-load on
    first spawn. Saves 60-70% initial download.
  - Or **draco-compress** the mesh + use `meshoptimizer` glb-transform
    on the file. Probably 31 → ~12 MB.

### 2.2 Scale and orientation

| Axis | Extent | Maps to |
|---|---|---|
| X | 0.81 | Across shoulders (all-fours) |
| Y | 1.33 | Floor to top of hump (all-fours) |
| Z | 2.34 | Nose to tail base |

**These are real-world American Black Bear measurements** (≈ 1.0 m at
shoulder, ~2 m long). The model is in metres. **Use `scale = 1.0`**.

For a standing-roar pose (idle stand-oneoff clips), the bear briefly
reaches ≈ 2.4 m tall, which the rig handles correctly without our
intervention.

| Setting | Value |
|---|---|
| `scale` | `1.0` |
| `yOffset` | `0` (auto `footOffsetY`) |

Forward axis is **+Z** — note this differs from Cravel (-Z) and the
crocodile (-Z). Either flip the group's Y-rotation by π at load:

```ts
template.group.rotation.y = Math.PI;
```

…or add a per-def `forwardAxis: '+z'|'-z'` to `EnemyArchetype` and
have the AI/locomotion code multiply heading by ±1 accordingly. The
latter is cleaner and supports any future enemy with arbitrary
authoring orientation.

### 2.3 Material

Standard PBR — drop in with no overrides. Bump `envMapIntensity = 0.7`
to read the IBL like other quadrupeds.

---

## 3. Colliders & hitboxes

Bear is **wide** for its length — torso capsule should be wider than
Cravel's.

### 3.1 Broad body capsule

| Property | Value |
|---|---|
| Axis | Z |
| Radius | 0.45 m |
| Length | 1.4 m |
| Centre offset | (0, 0.7, 0.0) |

When the bear plays a `stand_oneoff` (rear-up), at runtime extend the
capsule to (radius 0.5, length 1.6, vertical Y) to match the new
silhouette. Drive this from a `stancePose: 'quad'|'biped'` flag set
when each clip starts.

### 3.2 Per-bone hitboxes

| Bone | Shape | Tag | Crit mult |
|---|---|---|---|
| `Head_75` | sphere r 0.30 | `head` | ×2.0 |
| `fJaw_43` | sphere r 0.22 | `head` | ×2.0 |
| `Spine4_79` | sphere r 0.45 | `torso_top` (chest) | ×1.0 |
| `Spine2_83` | sphere r 0.45 | `torso_mid` | ×1.0 |
| `Hips_107` | sphere r 0.40 | `torso_bot` | ×1.0 |
| `LeftArm_17` / `RightArm_28` | sphere r 0.22 | `front_limb` | ×0.6 |
| `LeftUpLeg_105` / `RightUpLeg_95` | sphere r 0.24 | `back_limb` | ×0.6 |
| `Tail02_7` | sphere r 0.10 | `tail` | ×0.4 |

Crit window: while playing `bear_idle_alerted_bark_01` or
`bear_idle_stand_oneoff_*` (mouth open, chest exposed),
`Spine4_79` switches to ×2.5 — the player can punish the roar
telegraph.

### 3.3 Active attack hitboxes

| Move | Bone anchor | Shape | Active window | Damage tag |
|---|---|---|---|---|
| Maul (left swipe) | `LeftHand` (terminal of arm chain) | capsule r 0.4 × len 1.0 | 0.30 – 0.55 s of `bear_attack_01` | `claw` |
| Maul (right swipe) | `RightHand` | capsule r 0.4 × len 1.0 | 0.55 – 0.80 s of `bear_attack_01` | `claw` |
| Body slam | `Spine2_83` | sphere r 0.6 (sweep) | 0.20 – 0.55 s of `bear_low_pose_to_jump_fwd_01` | `blunt` |

The bear's attack clip is two-paw, so it fires *two* hitboxes within
the same clip, separated in time. This should feel like the iconic
1-2 swipe combo from Souls/Monster Hunter bears.

---

## 4. Animation graph

Bear has the richest graph of the three planned enemies.

```
                ┌──────────────────────────────────────────────┐
                │  IDLE_STATIC                                 │
                │   ↑ idle_bark / idle_smell / idle_eat /      │
                │     idle_stand_oneoff (random ambient)       │
                └────┬───────────────────────┬─────────────────┘
                     │ player detected       │
                     │ AND dist > 12         │ AND dist ≤ 12
                     ▼                       ▼
            ┌──────────────────┐   ┌───────────────────────┐
            │  IDLE_ALERTED    │   │  IDLE_BARK_ALERTED    │
            │  (turn-in-place  │   │  (vocal warning, 2.3s)│
            │   clips fire as  │   │  → COMBAT after clip  │
            │   needed)        │   └───────────────────────┘
            └────┬─────────────┘
                 │ commit to chase
                 │ via `idle_pose_01_to_walk_fwd`     (start clip)
                 ▼
            ┌──────────────────┐
            │ WALK_FWD (loop)  │
            └────┬─────────────┘
                 │ accelerate via `idle_to_canter_fwd` then loop canter
                 ▼
            ┌──────────────────┐
            │ CANTER_FWD       │
            └────┬─────────────┘
                 │ enrage / dist closing → run
                 ▼
            ┌──────────────────┐                ┌────────────────┐
            │ RUN_FWD (loop)   │ ─────dodge──→  │ JUMP (4-way)   │
            └────┬─────────────┘                └────────────────┘
                 │ dist < attackRange
                 ▼
            ┌──────────────────┐ on hit ─→ HIT_REACT
            │ ATTACK_MAUL      │ on miss → RECOVER → CANTER
            └──────────────────┘

      HIT_REACT picks one of:
         direction front  → `…_chest_front_01`
         direction back   → `…_chest_back_01`
         direction lft/rgt→ `…_chest_lft_01` (mirrored for right)
         severity light   → use the `_alerted_…` (1.4 s) variant
         severity heavy   → use the plain `_chest_…` (1.0–2.0 s) variant
         heavy hits also resets attack cooldown (a punish)

      DEATH picks one of 4 dead_reaction clips at random,
        based on damage direction (lft/rgt) and roll a /01 vs /02 variant.

      INJURED MODE (HP < 30%):
        - swap WALK_FWD → walk_fwd_injured_body
        - swap RUN_FWD  → run_fwd_injured_body
        - permanent +20% damage taken, -10% damage dealt (canonical
          "wounded animal" buff/debuff combo).
```

### 4.1 Clip sourcing per state

| State | Clip(s) | Loop / once | Crossfade |
|---|---|---|---|
| IDLE_STATIC | `bear_idle_static_pose_01` (looped) | loop | 0.30 s |
| IDLE ambient | random one of `idle_bark`, `idle_smell_01/02`, `idle_eat_01/02/03`, `idle_stand_oneoff_01/02/03`, with weights | once | 0.30 s |
| IDLE_BARK_ALERTED | `bear_idle_alerted_bark_01` | once | 0.30 s |
| Turn-in-place | `bear_turn_<dir>_<deg>_01` selected by yaw delta | once | 0.20 s |
| Start walk | `bear_idle_pose_01_to_walk_fwd` | once → WALK_FWD | 0.15 s |
| WALK_FWD | `black_bear_walk_fwd` (loop) + bank additives | loop | 0.20 s |
| Start canter | `bear_idle_eat_pose_01_to_canter_fwd` | once → CANTER | 0.15 s |
| CANTER | `bear_canter_fwd_01` (loop) | loop | 0.20 s |
| RUN | `bear_run_fwd_01` (loop) + bank additives | loop | 0.20 s |
| Stop run | `bear_run_fwd_to_idle_pose_01` (graceful) or `…_sharp_01` (sharp turn) | once | 0.15 s |
| ATTACK | `bear_attack_01` | once | 0.10 s |
| HIT (light) | `bear_hit_alerted_chest_<dir>_01` | once | 0.10 s |
| HIT (heavy) | `bear_hit_chest_<dir>_01` | once | 0.10 s |
| DEATH | `bear_dead_reaction_<dir>_<v>` | once, clamp | 0.05 s |
| JUMP | `bear_low_pose_to_jump_<angle>_<dir>` | once | 0.15 s |

### 4.2 Bank additives (banked turns)

Apply `bear_walk_bank_lft/rgt` and `bear_run_fwd_bank_lft/rgt_01` as
**additive overlays** on top of the base walk/run loops. Weight is
`clamp(yawRate / maxYawRate, -1, 1)`. This produces real banking on
turning chases, the same trick *Horizon Zero Dawn* uses for animals.

---

## 5. AI behaviors

The bear is a **heavy melee bruiser** — slow to commit, devastating
on contact, hard to flee from once it commits to a charge.

### 5.1 State machine (extends `CombatState`)

```
IDLE_STATIC  — patrol or graze (random ambient clip every 6-12 s)

IDLE_ALERTED ← player detected (LOS or scent radius), bark at player
              for 2.3 s as a telegraph. Holds position. Player can
              de-aggro by leaving aggro radius for 6 s during this state.

WALK         — close to ~12 m at 2.5 m/s

CANTER       — close to ~6 m at 4.5 m/s; can transition into JUMP

RUN_CHARGE   — committed sprint at 7.5 m/s; cannot be interrupted by
              hit-react until COMBAT range or until charge timer expires

JUMP_LUNGE   — used only from RUN_CHARGE when player rolls/dodges:
              one of the 4 jump_45/135 clips picked to land where the
              player just rolled to. (Rather than CHASE the dodge, we
              CUT IT OFF.)

COMBAT       — within attackRange (~2.2 m), play ATTACK_MAUL on cycle
              with cd 1.6 s

REPOSITION   — after a missed attack OR if player kites, run a 90°
              turn-in-place clip then re-enter CANTER

INJURED      — modifier set when HP < 30%, swaps locomotion clips,
              applies stat tweaks (§4 graph)

HIT_REACT    — directional, picked from damage hit angle

DEATH        — directional, terminal
```

### 5.2 Bark telegraph & de-aggro

`IDLE_ALERTED` lasts a full 2.3 s — long enough to give the player a
real "back away" window. This is intentional: it makes the bear feel
like a real animal that *gives a warning*, not a wave-style mob that
charges on sight. Combined with the high HP and damage, it creates a
"do you really want this fight?" moment.

If the player breaks line of sight + leaves the aggro radius (≈ 18 m)
for 6 s during `IDLE_ALERTED`, the bear returns to `IDLE_STATIC`. Once
in WALK or beyond, it commits.

### 5.3 Charge & jump-cut

The charge phase is the bear's signature move:

- Triggered by entering `RUN_CHARGE` (max 4 s duration).
- During charge, monitor the player's velocity vector. If the player
  performs a dodge-roll (their `isDodging` flag), and the bear is
  within 4 m, **interrupt RUN_CHARGE** with the appropriate `jump_45`
  or `jump_135` clip in the dodge direction.
- The jump's land point is the player's predicted position 0.4 s
  ahead. This makes dodging *forward* into the bear a deathtrap and
  *sideways* dodges only barely safe. Keep the player honest.

### 5.4 Attack pattern

Single attack clip → keep it interesting via:
- **Mirror**: every other attack, mirror the clip via a temporary
  scaling of `model.scale.x = -1` for the duration of the clip, then
  restore. This is a render-time pose flip, not a clip modification —
  trivial pattern in Three.js.
- **Speed jitter**: `mixer.timeScale` ∈ [0.9, 1.1] randomized per
  attack — breaks rhythm.
- **Combo**: ~25% chance the attack chains into a second attack with
  no recovery, signalled by a brief "huff" SFX between them.

### 5.5 Block / parry interaction

Bear's attacks have **high poise damage** (60). Even blocked attacks
stagger the player and chip stamina. Players can't tank a bear via
shield alone — must combine block-cancel + roll. Encourages the
project's full combat moveset.

---

## 6. Pathfinding

Standard YUKA, similar to Cravel but tuned heavier:

- **Vehicle config**: `maxSpeed = 7.5` (run), `maxForce = 30`,
  `mass = 4`, `boundingRadius = 1.0`.
- **Turn-in-place authority**: when YUKA's desired heading change
  exceeds ~75°, instead of sharply rotating the vehicle, **freeze
  YUKA velocity** and play the appropriate `bear_turn_…_01` clip.
  Resume YUKA when clip ends. This is what makes the turns look real.
- **Obstacle avoidance**: required (bear is wide). Same
  `ObstacleAvoidanceBehavior` as Cravel.
- **Slope handling**: `GroundSampler.sampleHeight` per frame as for
  Cravel.
- **Pack/territory**: future hook — a bear has a "den" position; if
  the player crosses ≈ 8 m of the den, bear immediately enters
  `IDLE_ALERTED`, reducing the LOS dependency. Not v1.

---

## 7. Combat data (single source of truth)

```ts
// artifacts/arpg-game/src/game/enemies/BearDef.ts
export const BEAR: EnemyArchetype = {
  key: 'bear',
  modelPath: '/models/enemies/bear/bear.glb',
  scale: 1.0,
  yOffset: 0,
  forwardAxis: '+z',          // see §2.2
  archetype: 'heavy_melee',

  // Stats
  maxHealth: 540,
  damageMultiplier: 1.0,
  expReward: 140,
  tier: 4,

  // Movement
  walkSpeed: 2.5,
  canterSpeed: 4.5,
  runSpeed: 7.5,
  chargeMaxDuration: 4.0,
  turnRate: 3.0,              // rad/s while WALKing
  bigTurnThreshold: 1.31,     // ~75° → triggers turn-in-place clip

  // Combat ranges
  alertRange: 18,
  engageRange: 2.2,
  fleeHpRatio: 0.0,           // never flees
  poiseMax: 220,              // very tanky against poise
  poiseRegenPerSec: 30,
  injuredHpRatio: 0.30,

  // Body
  capsule: { radius: 0.45, length: 1.4, offset: [0, 0.7, 0.0] },
  bipedalCapsule: { radius: 0.50, length: 1.6, axis: 'y',
                    offset: [0, 1.2, 0.0] },  // for stand-oneoff poses

  // Hitboxes — see §3.2
  hitboxes: [...],

  // Moves — see §3.3
  moves: {
    maul: {
      clip: 'bear_attack_01',
      dur: 0.90, cd: 1.6,
      windows: [
        { start: 0.30, end: 0.55, dmg: 48, kb: 7, poise: 60,
          anchor: 'LeftHand', shape: 'capsule', radius: 0.4, length: 1.0,
          tag: 'claw' },
        { start: 0.55, end: 0.80, dmg: 48, kb: 7, poise: 60,
          anchor: 'RightHand', shape: 'capsule', radius: 0.4, length: 1.0,
          tag: 'claw' },
      ],
      mirrorEveryOther: true,
      speedJitter: [0.9, 1.1],
      comboChance: 0.25,
    },
    bodySlam: {
      clip: 'bear_low_pose_to_jump_fwd_01',
      dur: 0.67, cd: 7.0,
      windows: [{ start: 0.20, end: 0.55, dmg: 36, kb: 12, poise: 80,
                  anchor: 'Spine2_83', shape: 'sphere', radius: 0.6,
                  tag: 'blunt' }],
    },
    jumpDodge: {
      clips: {
        '45L':  'bear_low_pose_to_jump_45_lft',
        '45R':  'bear_low_pose_to_jump_45_rgt',
        '135L': 'bear_low_pose_to_jump_135_lft',
        '135R': 'bear_low_pose_to_jump_135_rgt',
        'fwd':  'bear_low_pose_to_jump_fwd_01',
      },
      dur: 0.67, cd: 5.0, // shared cd with bodySlam
    },
  },

  // Animation routing — full pipeline thanks to clip count
  anims: {
    idle:        'bear_idle_static_pose_01',
    idleAmbient: ['bear_idle_bark_01', 'bear_idle_smell_01',
                  'bear_idle_smell_02', 'bear_idle_eat_01',
                  'bear_idle_eat_02', 'bear_idle_eat_03',
                  'bear_idle_stand_oneoff_01',
                  'bear_idle_stand_oneoff_02',
                  'bear_idle_stand_oneoff_03'],
    alerted:     'bear_idle_alerted_bark_01',
    walk:        'black_bear_walk_fwd',
    walkBank:    { lft: 'black_bear_walk_bank_lft',
                   rgt: 'black_bear_walk_bank_rgt' },
    canter:      'bear_canter_fwd_01',
    run:         'bear_run_fwd_01',
    runBank:     { lft: 'bear_run_fwd_bank_lft_01',
                   rgt: 'bear_run_fwd_bank_rgt_01' },
    walkInjured: 'bear_walk_fwd_injured_body_01',
    runInjured:  'bear_run_fwd_injured_body_01',
    turn90Lft:   'bear_turn_lft_90_01',
    turn90Rgt:   'bear_turn_rgt_90_01',
    turn180Lft:  'bear_turn_lft_180_01',
    turn180Rgt:  'bear_turn_rgt_180_01',
    startWalk:   'bear_idle_pose_01_to_walk_fwd',
    stopRun:     'bear_run_fwd_to_idle_pose_01',
    stopRunSharp:'bear_run_fwd_to_idle_sharp_01',
    hit: {
      lightFront: 'bear_hit_alerted_chest_front_01',
      lightBack:  'bear_hit_alerted_chest_back_01',
      lightSide:  'bear_hit_alerted_chest_lft_01',
      heavyFront: 'bear_hit_chest_front_01',
      heavyBack:  'bear_hit_chest_back_01',
      heavySide:  'bear_hit_chest_lft_01',
    },
    death: ['bear_dead_reaction_lft_01', 'bear_dead_reaction_lft_02',
            'bear_dead_reaction_rgt_01', 'bear_dead_reaction_rgt_02'],
  },

  // Loot
  lootTableId: 'tier4-mammal',
};
```

---

## 8. Integration steps

Most overlap with the Cravel plan (§8) and Crocodile plan (§8). Bear-specific:

1. **Forward-axis support** in `EnemyArchetype` — flip group rotation
   on load when `forwardAxis === '+z'`.
2. **Directional hit-react picker** — given damage direction in the
   bear's local space, pick `front/back/lft` (mirroring lft for rgt).
   New `pickDirectionalClip(angle, light/heavy)` helper.
3. **Turn-in-place driver** — when YUKA's heading delta exceeds the
   threshold, freeze the vehicle and run a one-shot turn clip with
   manual yaw lerp. Generic — any future enemy can use this.
4. **Bank additive overlays** — set up additive blending on
   walk/run loops weighted by yawRate. Three.js mixer supports this
   via `AnimationAction.setEffectiveWeight` + a separate "additive"
   action.
5. **Mirror-attack helper** — flip `model.scale.x = -1` for the
   duration of an attack action without breaking shadows; restore on
   `finished` callback. Trivial but worth a util.
6. **Charge / jump-dodge AI** — read `player.isDodging` and player
   velocity to pick a jump clip. Lives in `EnemyBrain`.
7. **Injured mode swap** — at `hp < injuredHpRatio`, swap walk/run
   clip handles and apply the stat tweaks (+20% dmg taken, -10% dmg
   dealt).
8. **Bestiary entry** — add to `src/data/bestiary.ts` with a
   tier-4 threat marker.
9. **(Critical) — replace asset before any release.** Wire the
   integration so swapping the model is a one-line change in
   `BearDef.modelPath`. The 81-clip motion design only requires that
   the replacement rig has the same bone names; if it doesn't, we'll
   need a small remap table.

---

## 9. Known follow-ups (out of v1 scope)

- **Replace the model** with a properly-licensed bear. (See license
  warning above. Non-negotiable for release.)
- **Cub / mother dynamic** — when 1 cub is nearby and the player is
  within X m of the cub, the mother enters permanent `RUN_CHARGE`
  with no de-aggro. Powerful narrative beat for an environmental zone.
- **Climb / dig** — clips don't exist for these. Out of scope.
- **Den system** — territorial behavior described in §6.
- **Honey lure** — environmental item that distracts the bear into
  the `idle_eat_*` clips. Adds a stealth path.

---

## 10. Quick reference card

```
Bear (bear) · tier 4 · heavy melee
HP 540  ·  Walk 2.5  ·  Canter 4.5  ·  Run 7.5 m/s  ·  scale 1.0
Body capsule:    quad r 0.45 × L 1.4 (extends to biped on stand-oneoffs)
Crit zones:      head ×2.0  ·  chest during bark/stand ×2.5
Moves:           Maul 1-2 (48d × 2 swipes)  ·  Body slam 36d  ·  Jump-cut dodge
Telegraph:       2.3 s alerted-bark before commit (de-aggro window)
HP-flee:         never  ·  Injured mode at 30% (-10% dmg dealt, +20% taken)
Animations:      81 clips — full directional hit/death + 5-way jumps + turns
LICENSE:         CC-BY-NC (ripped IP) — fixture only, NOT for release
```

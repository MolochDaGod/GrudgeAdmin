# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Artifacts

### ARPG Game (`artifacts/arpg-game`) — pivoting to Survival
- Full 3D action game using Three.js 0.183 + React
- Three camera modes: F1 First Person, F2 Third Person, F3 ARPG over-the-shoulder
- WASD movement, mouse aiming, LMB attack, RMB block/parry, Shift roll, Space jump
- Dual weapon system (Q to swap), 1-5 ability hotkeys, T for skill tree
- Skill tree with 4 stat branches + 5 unlockable abilities
- Enemy wave system with **Yuka-powered AI** (pursuit, separation, ranged strafe/shoot):
  - `EnemyBrain.ts` — YUKA.PursuitBehavior + ArriveBehavior + FleeBehavior + WanderBehavior per enemy vehicle
  - State machine: IDLE → PURSUE → COMBAT → FLEE; melee enemies chase, ranged strafe at 17m engagement range
  - Manual inter-enemy separation loop prevents stacking
  - Ranged enemies (25-45% by wave) fire orange projectiles with slight gravity arc; `onEnemyShotHit` callback
- **Account Login** (`artifacts/arpg-game/src/game/identity.ts`, `src/components/LoginScreen.tsx`):
  - Startup screen offers two entry paths: **Sign in with Puter** (https://docs.puter.com/Auth/, scope `['email']`) or **Continue as Guest**
  - Puter.js loaded globally via `<script src="https://js.puter.com/v2/">` in `index.html` (the `/v2/puter.js` URL 404s — use the bare `/v2/` endpoint)
  - Produces a stable **grudge-id** of the form `puter_<uuid>` or `guest_<uuid>` (underscore separator — colon is unsafe in URL paths and GCS object names)
  - Cached identity persists in localStorage key `grudge_nexus_identity`; `initIdentity()` re-verifies Puter sessions on boot but treats CDN/network failure as offline (keeps cached identity instead of logging the user out)
  - LoginScreen always shows the chooser on visit; cached players see "Resume as <name>" with Continue/Switch-account buttons
  - App.tsx flow: `'login' → 'creation' → 'game'`
- **Cloud Save via Object Storage** (`artifacts/arpg-game/src/game/SaveGameService.ts`):
  - SaveGameService uses the grudge-id from the identity manager as the cloud save key (with backwards-compat fallback to a legacy random UUID under `grudge_nexus_session_id`)
  - Auto-saves every 90s + `beforeunload` beacon
  - Server stores JSON at `grudge-nexus/saves/<grudgeId>.json` in GCS bucket
  - API routes: `POST/GET/DELETE /api/savegame/:sessionId` in `artifacts/api-server/src/routes/savegame.ts`; `safeSessionId()` validator accepts both legacy hex-UUIDs and `(puter|guest)_<uuid>` grudge-ids
  - `_readLocal()` validates `data.sessionId === this.sessionId` so signing into a different account can't surface another account's local save
  - `@google-cloud/storage` in api-server; Replit sidecar auth
- **Survival systems** (Tab inventory · C craft · B build):
  - Survival vitals: HP, hunger, thirst, stamina, fatigue, body temperature, bleeding/infected status
  - 100+ item catalog in `src/game/survival/SurvivalItems.ts` (food/water/medical/tools/melee/pistol/rifle/shotgun/smg/ammo/material/clothing/structure/scope)
  - 16 crafting recipes with workstation gating in `src/game/survival/Recipes.ts` (campfire/cooking_rack/workbench/drying_rack)
  - SurvivalHUD always-on vital bars (bottom-right), SurvivalInventory grid with category tabs, CraftingPanel with can-craft state, BuildMenu placeable structures palette
  - Opening any survival panel exits pointer lock + pauses engine; closing restores both
  - Survival assets under `public/assets/survival/{items,weapons/{pistols,rifles,shotguns,smg,melee,explosives,specials,scopes},textures,characters}`
- **Real 3D character models via GLTFLoader / FBXLoader:**
  - Player: Retro Survivors GLB (male_survivor_1.glb) with AnimationMixer support
  - Enemies: 6 Killers Pack FBX types (clown/doctor/masked/miner/scarecrow/seaexplorer) each with texture
  - Procedural fallback if model fails to load
- **Volumetric Sky — `src/game/world/VolumetricSky.ts`:**
  - Raymarched ground + volumetric-cloud sky from Shadertoy flyover fog shader
  - `iChannel0` texture replaced with GLSL procedural value noise (no asset dependency)
  - Full-screen background quad: renderOrder -1000, depthTest/depthWrite false
  - 25 march steps (was 50), no iMouse, slowly drifts/orbits on its own
  - Replaces old static `MeshBasicMaterial` sky sphere + star Points system
  - `SceneBuilder.updateSky(time, aspect)` called from GameEngine each frame
- **GPU Shader VFX — `src/game/NoiseSphereVFX.ts`:**
  - Raymarched noise-sphere shader (adapted from Shadertoy fire-ball, optimised: 6 noise octaves / 12 march steps)
  - Billboard PlaneGeometry that always faces camera; additive blending
  - 7 presets: fire, ice, lightning, void, heal, damage, impact (all HDR-range uColor values)
  - Fireball projectile now IS the noise sphere (replaces MeshBasicMaterial); fire trail spawns small flashes
  - Berserker rage → red damage sphere burst; Lightning strike → lightning sphere at impact; Shield bash → white impact flash
  - Damage taken from enemies → red damage flash at player position
  - `flash()` for one-shot bursts, `kill()` for early cleanup, `dispose()` for GPU free
- **Three.js Best Practices Applied:**
  - AssetManager: LoadingManager, GLTFLoader, FBXLoader, model template caching & cloning
  - MeshStandardMaterial (PBR) throughout, replacing MeshLambertMaterial
  - outputColorSpace = SRGBColorSpace, ACESFilmicToneMapping
  - PCFShadowMap, proper shadow.bias
  - HemisphereLight + DirectionalLight + PointLights for atmospheric lighting
  - Shared geometries/materials (BufferGeometry, instancing pattern for rocks/pillars)
  - Proper dispose() for all geometries, materials, textures
  - AnimationMixer per character instance (mixer.update(dt))
  - Loading progress bar in GameCanvas with assetsReady gate on Enter Dungeon
- **Procedural Open World (4 miles × 4 miles):**
  - `src/game/world/Noise.ts` — pure Perlin noise + fBm + ridged noise (no external deps)
  - `src/game/world/WorldGen.ts` — island-masked heightmap, 8 biomes, seeded settlements (towns/camps/caves/outposts)
  - `src/game/world/WorldChunkManager.ts` — 7×7 = 49 active chunks (256m each), vertex-color biomes, instanced biome-matched trees per chunk, BVH per chunk
  - `src/game/world/WaterPlane.ts` — full-world animated water shader at sea level (scrolling normals, fresnel opacity)
  - `src/game/world/FeaturePlacer.ts` — settlement buildings, survivor camps, cave entrances, watch towers; animated campfires
  - `src/game/world/RoadSystem.ts` — Infinite Lands–style spline road system: A* on 48m grid (slope/water cost), CatmullRomCurve3 smoothing, terrain-hugging ribbon mesh
  - `sampleTerrainHeight()` in TerrainBuilder.ts now proxies to `worldHeight()` from WorldGen
- Models location: `artifacts/arpg-game/public/models/`
  - `characters/` — 4 Retro Survivor GLBs + Casual M/F GLTF
  - `enemies/` — Enemy GLBs
  - `fists_fp.glb` — First-person fist hands model (active, loaded in PlayerController)
  - `animations/universal/UAL1_Standard.glb` + `UAL2_Standard.glb` — Universal Animation Libraries
  - `environment/kaykit_dungeon/` — 185 KayKit dungeon prop GLBs (walls, tiles, chests, weapons, scaffolds…)
  - `props/resources/` — 76 KayKit ResourceBits GLTF (metals/fuel/wood/stone/textiles)
  - `props/tools/` — 49 KayKit RPGTools GLTF (crafting tools/items)
  - `props/containers/` — 8 BuildMaterials GLBs (barrel/chest/crate)
  - `weapons/animated/knife|pistol|rifle/scene.gltf` — FP viewmodel GLTFs with PBR textures
  - `weapons/` — Stylized_Guns.fbx + textures
  - `survival/` — Survival item GLBs
  - `hairstyles/` — ~12 hair mesh GLBs
- **Full asset catalog:** `artifacts/arpg-game/ASSET_CATALOG.md` — documents all 40 source archives, what's web-ready, what needs conversion, and file locations within `public/`.

### API Server (`artifacts/api-server`)
- Express 5 backend
- Serves health endpoint at `/api/healthz`

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

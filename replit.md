# Workspace

## Overview

This project is a pnpm workspace monorepo utilizing TypeScript, focused on developing **Grudge Nexus**, a survival MMO. It currently consists of three first-class artifacts: the game client (`artifacts/arpg-game`), the API server (`artifacts/api-server`), and the admin panel (`artifacts/admin`). The game is built on Three.js with a survival systems layer; the server owns identity, characters, prefabs, and the asset bridge; the admin panel is the operator UI for prefab and asset CRUD.

## MMO Foundation Architecture

The world is **scriptable end-to-end**: every entity that can appear in the world (monster, NPC, player body type, item, vfx, container, structure) is a row in the `prefabs` Postgres table, editable from the admin panel without a code deploy. Identity flows are split:

- **Identity** is the raw login (Puter or guest), exposed as a `grudgeId` (e.g. `puter_<uuid>`, `guest_<uuid>`, `local-Default`).
- **Account** (`accounts` table) is the canonical record per identity, keyed on `grudgeId`.
- **Characters** (`characters` table) belong to an account, many per account, each with its own `config` (appearance, body type, gender) and `saveData` blob. The game stores per-tab "active character" state in `localStorage` and scopes every subsequent storage key with that character's id, so the same browser can have multiple independent saves.
- **Prefabs** (`prefabs` table) define every entity. `kind` ∈ {`monster | npc | player_body | item | vfx | container | structure`}. The `data` JSON column carries kind-specific fields (hp/speed/damage/aggroRange for monsters, body proportion presets for `player_body`, etc.). `draft = true` rows are admin-only and skipped by the client `PrefabRegistry`.
- **Spawn rules** (`spawn_rules` table) attach prefabs to world conditions (biome, distance, wave, weight); the spawner reads them at boot.
- **PrefabRegistry** (game client) fetches `/api/prefabs` once on boot, caches in `localStorage` (`grudge:prefab_cache:v1`, 4-second timeout), and exposes a derived `enemyDefs` map. `EnemyManager` and `AssetManager` consume the registry instead of hard-coded `ENEMY_TYPE_KEYS`. A static fallback keeps the game playable if the API is down.
- **Multi-character flow**: `LoginScreen → CharacterSelect → CharacterCreation/GameCanvas`. Legacy single-save installs are migrated into a "Default" character on first load.

## Storage Layout

Object storage uses prefix conventions so the admin panel and seed scripts can locate assets deterministically:

- `models/{kind}/{prefab_id}/model.{glb,gltf,fbx}` — primary mesh per prefab
- `textures/{prefab_id}/<name>.{png,ktx2}` — diffuse + supporting textures
- `vfx/{prefab_id}/<effect>.{png,glb}` — projectile sprites and per-prefab vfx
- `audio/{prefab_id}/<name>.{ogg,mp3}` — voice clips and SFX (future)
- `icons/{kind}/{prefab_id}.svg` — auto-generated procedural icons for monster/npc/player_body prefabs (see `pnpm --filter @workspace/scripts run generate-prefab-icons`)
- `_drafts/...` — anything uploaded but not yet attached to a published prefab

R2 holds the canonical files; D1 holds the catalog metadata (path, content-type, size, sha256, tags). The admin Assets page presigns PUTs against R2 and finalizes catalog rows in D1 in a two-step `/upload` → `/upload/complete` flow.

**Degraded mode (D1 catalog unreachable):** `GET /api/assets` and `GET /api/assets/:id` fall back to listing R2 (assets + objectstore buckets) and GCS directly via `listFromStorage()` and respond with `storageOnly: true`. In this mode rows have minimal metadata (no `sha256`, `width/height`, `duration_ms`, or `tags`), and the listing is capped at 25k entries per backend. Writes (`POST /upload`, `DELETE /:id`) still require D1.

## Admin Panel

`artifacts/admin` is a React + Vite app served at `/admin/` behind a bearer token gate.

- **Auth:** the API server reads `ADMIN_TOKEN` from env, falling back to a generated value persisted to `.local/.admin_token` (gitignored, mode 0600). The panel sends `Authorization: Bearer <token>` via the `setAuthTokenGetter` hook on the shared `@workspace/api-client-react` fetcher; the token lives in `localStorage['grudge_admin_token']`.
- **Pages:**
  - `/prefabs` — list with kind filter and search, JSON editor for the `data` column, create/update/delete via the generated React Query hooks.
  - `/assets` — D1 catalog browser with search/tag/source filters, R2 upload (presigned PUT then complete), delete from catalog.
  - `/characters` — lookup by grudge id → drill into the account's character list with delete.
- **Read endpoints** (`GET /api/prefabs`, `GET /api/characters?accountId=`, `GET /api/assets`) are public so the game and tooling can use them. **All write endpoints** (`POST/PUT/DELETE /api/prefabs`, `POST/DELETE /api/spawn-rules`, all destructive `/api/assets/*`) sit behind the `requireAdmin` middleware.

## Known Gaps / Follow-ups

- **Player identity is not yet authenticated server-side.** The `/api/accounts` and `/api/characters` endpoints currently trust the client-supplied `grudgeId` / `accountId`, which means anyone who can guess or enumerate UUIDs could read or mutate another player's account or characters (classic IDOR). Mitigations to add before public launch:
  - Sign every game request with a session token derived from the Puter identity, and verify it server-side on `/accounts` + `/characters` writes.
  - Bind every `/characters/*` mutation to the requesting account by joining on `characters.account_id` before allowing read/update/delete.
  - Rate-limit `/accounts/upsert` so the endpoint cannot be used to spray-create accounts.
- **Cloud save key migration.** The cloud save sessionId now optionally carries a `__<characterUuid>` suffix (`SaveGameService.getOrCreateSessionId`); the server-side validator (`safeSessionId` in `routes/savegame.ts`) accepts the new format alongside the legacy `puter_*` / `guest_*` / raw-UUID forms. Old single-character GCS objects remain accessible because the bare `grudgeId` form still validates.

## User Preferences

I prefer iterative development with clear communication on major changes. I appreciate detailed explanations, especially regarding architectural decisions.

## System Architecture

The project is structured as a pnpm workspace monorepo using Node.js 24 and TypeScript 5.9.

**Core Technologies:**
- **Package Manager:** pnpm
- **API Framework:** Express 5
- **Database:** PostgreSQL with Drizzle ORM
- **Validation:** Zod (`zod/v4`), `drizzle-zod`
- **API Codegen:** Orval (from OpenAPI spec)
- **Build Tool:** esbuild (CJS bundle)

**ARPG Game (`artifacts/arpg-game`):**
- **Graphics Engine:** Three.js 0.183 + React for a full 3D action game.
- **Camera Modes:** First Person, Third Person, ARPG over-the-shoulder.
- **Input System:** Standard WASD movement, mouse aiming, combat actions (attack, block/parry, roll, jump), dual weapon system, skill hotkeys.
- **Character Progression:** Skill tree with stat branches and unlockable abilities.
- **AI System:** Yuka-powered AI for enemies, featuring pursuit, separation, and ranged combat behaviors, managed by a state machine (IDLE → PURSUE → COMBAT → FLEE).
- **Identity Management:** Account login via Puter.js for `puter_<uuid>` identities or guest access for `guest_<uuid>`, with identity caching in `localStorage`.
- **Cloud Save:** `SaveGameService` utilizing `grudge-id` for cloud saves, auto-saving every 90 seconds and on `beforeunload`. JSON data is stored in a GCS bucket via the API server.
- **Survival Systems:** HP, hunger, thirst, stamina, fatigue, body temperature, bleeding/infected status. Features a 100+ item catalog, 16 crafting recipes with workstation gating, and dedicated HUD/inventory/crafting/build panels.
- **3D Models:** Real 3D character models loaded via GLTFLoader/FBXLoader for players and enemies.
- **Character Model Layout (MMO-style, body-type-first):**
    - `public/models/characters/<gender>/<body_type>.{glb,gltf}` — flat per-gender catalog. Two purpose-built `survivor` builds (athletic.glb, lean.glb) plus the Quaternius pack (~10–11 silhouettes per gender) used as **body-type silhouettes with built-in starter clothing**, NOT as outfit overlays.
    - `public/models/characters/base/{male,female}.gltf` — true-base "heroic" Superhero bodies, paired with sidecar `.bin` files and shared textures in the same folder. These are the equip canvas for the future gear system.
    - `public/models/gear/{head,chest,legs,feet,hands,back,shoulders}/` — empty slot tree, populated as the equip system lands. Future gear meshes will be UUID-keyed per item and attached to the equipped slot on the base mesh.
    - `src/game/CharacterConfig.ts` exports the single source of truth: `BODY_TYPES` (24 entries, grouped by `category` = `'survivor' | 'base' | 'civilian'`), `STARTING_MODEL` (per-gender default), and `getBodyTypesForGender(g)`.
    - `STARTING_MODEL` defaults to `<gender>/athletic.glb` (the survivor mesh) and `DEFAULT_CHARACTER_CONFIG.bodyProportion = 'athletic'`. Legacy `'regular'` ids in saved characters are auto-migrated to `'athletic'` in `characterStorage.ts`.
    - The Identity tab in `CharacterCreation.tsx` renders the body-type picker from `BODY_TYPES`, grouped by category, with the survivor 3D mesh shown by default. The previous WebGL fallback bug (silhouette SVG instead of mesh) was fixed with a defensive context probe and an idempotent renderer-init guard so React StrictMode doesn't trigger a second context creation on the same canvas.
- **Environmental Graphics:**
    - **Volumetric Sky:** Raymarched ground and volumetric clouds from a Shadertoy shader, replacing previous static skyboxes.
    - **GPU Shader VFX:** Raymarched noise-sphere shader for various effects (fire, ice, lightning, void, heal, damage, impact), used for projectiles and character effects.
- **Three.js Best Practices:** Extensive use of AssetManager, PBR materials (MeshStandardMaterial), proper color management (SRGBColorSpace, ACESFilmicToneMapping), shadow mapping (PCFShadowMap), optimized lighting (HemisphereLight, DirectionalLight, PointLights), shared geometries/materials, and proper resource disposal.
- **Procedural Open World:** A 4x4 mile world generated using Perlin noise, fBm, and ridged noise. Features an island-masked heightmap, 8 biomes, seeded settlements, and a `WorldChunkManager` for efficient rendering of 49 active chunks. Includes an animated water plane, feature placement (buildings, camps, caves), and an A*-based spline road system.
- **Asset Management:** A full asset catalog (`ASSET_CATALOG.md`) detailing all source archives, web-readiness, and file locations within `public/`.
- **VFX & Projectile Pipeline (Nexus Era):**
    - **VFX Streaming:** VFX assets are streamed on demand, managed by `VFXLibrary.ts` for loading, caching, and cloning `THREE.Group` objects. Includes prewarming capabilities.
    - **Projectile System:** `ProjectileSystem.ts` handles physics and visuals for projectiles, supporting linear, ballistic, and homing trajectories. Features built-in tracers, optional `trailGLB` attachments, pooled clones, and raycast hit detection with `onHit` callbacks.
    - **Bullet Management:** `Bullets.ts` provides helpers for retrieving bullet mesh templates from a multi-mesh `BULLET_AMMO_SET` GLB and defines default bullet options.

**API Server (`artifacts/api-server`):**
- **Framework:** Express 5 with pino-http logger, CORS, and JSON body parser.
- **Endpoints:**
    - `GET /api/healthz`: Liveness probe.
    - `POST/GET/DELETE /api/savegame/:sessionId`: Grudge Nexus cloud save management.
    - `/api/assets/*`: Asset Bridge for unified asset management.

**Asset Bridge (`src/lib/{r2Storage,d1Client,assetBridge,assetCatalogSchema}.ts`):**
- Unifies Replit App Storage (GCS), Cloudflare R2, and Cloudflare D1 (catalog) for asset management.
- **R2 Client:** Uses AWS S3 SDK against Cloudflare R2 for public/CDN assets (`R2_BUCKET_ASSETS`) and internal object storage (`R2_BUCKET_OBJECTSTORE`).
- **D1 Client:** Interacts with Cloudflare D1 for asset cataloging, requiring `Account → D1: Edit` scope. Graceful degradation if D1 is unavailable.
- **Bridge Service:** Wraps GCS and R2 operations with `listGcs`, `listR2`, `diff`, `mirrorGcsToR2`, and catalog helpers (`catalogUpsert`, `catalogTag`, `catalogList`, `catalogGet`, `catalogDelete`).
- **D1 Schema:** `gn_assets`, `gn_asset_tags`, `gn_bridge_events` — the `gn_` prefix lets us coexist with other projects sharing the same D1 instance. Bootstrapped on API server boot. Token preference: `CF_D1_API` (purpose-built D1 token) is preferred over `CLOUDFLARE_USER_API` (which lacks `D1: Edit` in some envs).
- **Backfill:** `POST /api/assets/bridge/backfill` (admin) scans both R2 buckets + GCS and upserts a catalog row per object. Idempotent; per-row errors are isolated; returns `{scanned, upserted, failed, failures, scanWarnings}`. Sequential D1 writes ~100ms each.
- **Admin shell:** Multi-game admin console at `/admin/`. `Sidebar` is sectioned (`Admin → Dashboard`, `Grudge Nexus → Prefabs/Assets/Characters`, placeholder `+ Add game`). Old flat URLs (`/prefabs`, `/assets`, `/characters`) redirect to `/grudge/...`. `GET /api/admin/dashboard` powers the front page.
- **Asset preview modal:** `AssetViewerModal` (admin/components) renders `.glb/.gltf` via three.js + GLTFLoader + OrbitControls; raster/SVG via `<img>`. Disposes geometries, materials, AND traversed textures on unmount.
- **Asset conversion:** Right-click any source 3D asset (.fbx, .obj, .dae, .3ds, .ply, .stl, .blend, .gltf text, .x, .ms3d, .lwo, .md5mesh) on the Assets page → "Convert to GLB (game-ready)". Server route `POST /api/assets/:id/convert` (admin) HEADs the source to enforce a 256 MB cap, streams it from R2, runs `assimp export … -fglb2` in a tempdir with a 90s timeout, uploads the resulting `.glb` back to the same R2 bucket with `model/gltf-binary` content type, and upserts a new catalog row at `<stem>.glb`. Optional `targetKey` body field lets callers move the result; in that case both the R2 key and catalog `path` are kept in sync. Returns 207 if R2 write succeeds but D1 upsert fails. Reusable `ContextMenu` component (admin/components) handles viewport clamping + dismissal on outside click/scroll/ESC/resize.
- **Public Assets:** `GET /api/assets/public/<key>` streams files from public GCS, with aggressive caching.

## External Dependencies

- **Puter.js:** For user authentication and identity management within the game.
- **Google Cloud Storage (GCS):** Utilized by the API server (via Replit App Storage sidecar) for storing game save data and public assets.
- **Cloudflare R2:** Used by the Asset Bridge for storing public and internal game assets.
- **Cloudflare D1:** Used by the Asset Bridge as a database for the asset catalog.
- **AWS S3 SDK:** Used by the API server to interact with Cloudflare R2.
- **Yuka:** A JavaScript library for AI behaviors (pursuit, separation, etc.) in the ARPG game.
- **Three.js:** The 3D graphics library for rendering the game.
- **React:** Used for the game's UI and component structure.
- **Zod:** For schema validation.
- **Drizzle ORM:** For database interaction with PostgreSQL.
- **Orval:** For API client code generation from OpenAPI specifications.
- **esbuild:** For bundling the project.
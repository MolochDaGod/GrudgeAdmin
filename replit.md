# Workspace

## Overview

This project, **Grudge Nexus**, is a pnpm workspace monorepo using TypeScript, dedicated to building a survival MMO. It encompasses a game client, an API server, and an admin panel. The game client, built with Three.js, features a survival systems layer and a scriptable world where every in-game entity is defined by configurable prefabs. The API server manages player identity, character data, prefabs, and an asset bridge. The admin panel serves as the operational UI for managing prefabs and assets. The core vision is to provide a highly dynamic and extensible game world where content creators can define and modify game entities without requiring code deployments.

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

**MMO Foundation Architecture:**
The game world is designed to be scriptable end-to-end, with all entities (monsters, NPCs, player body types, items, VFX, containers, structures) defined as rows in a Postgres `prefabs` table, editable via the admin panel without code deployment.
- **Identity Flow:** Identity (login via Puter or guest) generates a `grudgeId`. An `Account` (canonical record) is linked to `grudgeId`, and `Characters` belong to an account, each with `config` (appearance) and `saveData`.
- **Prefab System:** `prefabs` table defines all entities with `kind` and `data` (JSON) for kind-specific properties.
- **Prefab Registry:** The game client fetches and caches prefabs from the API, providing a dynamic way to define in-game entities.
- **Asset Storage Layout:** Assets follow a prefix convention for deterministic location, stored across R2 (canonical files) and D1 (catalog metadata).

**ARPG Game (`artifacts/arpg-game`):**
- **Graphics Engine:** Three.js 0.183 + React for a full 3D action game.
- **Camera Modes:** First Person, Third Person, ARPG over-the-shoulder.
- **Input System:** Standard WASD movement, mouse aiming, combat actions, dual weapon system, skill hotkeys.
- **Character Progression:** Skill tree with stat branches and unlockable abilities.
- **AI System:** Yuka-powered AI for enemies, featuring pursuit, separation, and ranged combat behaviors, managed by a state machine.
- **Identity Management:** Account login via Puter.js or guest access with identity caching.
- **Cloud Save:** `SaveGameService` using `grudge-id` for cloud saves, auto-saving game state to GCS via the API server.
- **Survival Systems:** Comprehensive HP, hunger, thirst, stamina, fatigue, body temperature, bleeding/infected status, with a large item catalog, crafting, and dedicated UI panels.
- **3D Models:** Real 3D character models loaded via GLTFLoader/FBXLoader. Character models are designed for MMO-style customization, focusing on body-type-first with future gear system integration.
- **Environmental Graphics:** Volumetric sky, GPU Shader VFX for effects, and Three.js best practices for optimized rendering.
- **Procedural Open World:** A 4x4 mile world generated using Perlin noise, featuring biomes, seeded settlements, `WorldChunkManager` for efficient rendering, animated water, feature placement, and A*-based road system.
- **VFX & Projectile Pipeline:** VFX assets are streamed on demand and managed by `VFXLibrary.ts`. `ProjectileSystem.ts` handles physics and visuals for various projectile trajectories, with raycast hit detection and callbacks.

**API Server (`artifacts/api-server`):**
- **Framework:** Express 5 with pino-http logger, CORS, and JSON body parser.
- **Core Endpoints:**
    - `GET /api/healthz`: Liveness probe.
    - `POST/GET/DELETE /api/savegame/:sessionId`: Grudge Nexus cloud save management.
    - `/api/assets/*`: Asset Bridge for unified asset management.
    - `GET /api/admin/players/search?q=&limit=` (admin): substring/case-insensitive search across `accounts.grudge_id`, `accounts.display_name`, and `characters.name`. Response: `{ q, returnedCount, hasMore, results: [{ account, characters[], matchedFields[] }] }`. LIKE wildcards in `q` are escaped; per-source candidate cap is `limit+1` so `hasMore` is reported without an unbounded count; deterministic `ORDER BY` keeps the truncation boundary stable. Account-pass populates the merge map first, so identity matches win over character-only matches when results are clipped. Email is not stored as a separate column; SSO grudge ids that contain emails are still findable via substring match.

**Asset Bridge (`src/lib/{r2Storage,d1Client,assetBridge,assetCatalogSchema}.ts`):**
- Unifies Replit App Storage (GCS), Cloudflare R2, and Cloudflare D1 for asset management.
- **Functionality:** Provides unified operations for listing, mirroring, and cataloging assets across different storage providers. It includes a graceful degradation mechanism if D1 is unavailable.
- **D1 Schema:** Uses `gn_assets`, `gn_asset_tags`, `gn_bridge_events` tables, bootstrapped on API server boot.
- **Backfill:** Admin endpoint to scan storage and upsert catalog rows.
- **Admin Panel:** A React + Vite app for managing prefabs, assets, and characters. It includes features for asset upload, deletion, catalog browsing, and 3D model conversion to GLB.
- **Security:** Write endpoints are protected by `requireAdmin` middleware.

## Asset Storage — R2 Inventory

### `game-assets/glb/` prefix (78 files, ~1.25GB)
All 90 loose GLBs from `attached_assets/` were audited, deduplicated (12 exact-duplicate timestamped copies removed), and uploaded to the `grudge-assets` R2 bucket under `game-assets/glb/<clean-name>.glb`. Tagged `game-asset` + `glb`. Upload script: `scripts/upload-glbs.mjs` (resumable — skips catalog entries with confirmed size).

### `gruda-armada/` prefix (444 files)
Proprietary character GLBs with textures. Already cataloged. Source: `GLB_Files_1776387721819.zip` (165MB, contains nested sub-packs of character models).

### `3d-models/` prefix (37 files)
Misc model assets already in catalog.

### Archives NOT uploaded (engine-specific / source files)
- `MagicProjectilesVFX_*.zip` / `MuzzleFlashVFX_*.zip` / `magicvfx_*.zip` — Godot 4 `.tres`/`.gdshader`/GDScript (engine-specific)
- `VFXFootageExplosion_*.zip` — MP4 explosion footage (194MB video)
- `battle_monsters_*.zip` / `HumanCraftingAnimationsFREE_*.zip` / `craftpix-908976-*.zip` / `craftpix-net-700077-*.zip` / `Free_Stylized_Guns_*.zip` / `KayKit_Dungeon_Pack_*.zip` — FBX only (need conversion to GLB before upload)
- `Blend_Files_*.zip` — Blender `.blend` source
- `ARPG_1.21.8_WebGL_*.zip` — full WebGL game builds
- `Just_Survive_*.rar` / `Killers_Pack_By_Dime_*.rar` — Unity project files

## External Dependencies

- **Puter.js:** For user authentication and identity management.
- **Google Cloud Storage (GCS):** Stores game save data and public assets (via Replit App Storage).
- **Cloudflare R2:** Stores public and internal game assets.
- **Cloudflare D1:** Database for the asset catalog.
- **AWS S3 SDK:** Used for interacting with Cloudflare R2.
- **Yuka:** JavaScript library for AI behaviors.
- **Three.js:** 3D graphics library.
- **React:** For UI development.
- **Zod:** For schema validation.
- **Drizzle ORM:** For database interaction.
- **Orval:** For API client code generation.
- **esbuild:** For project bundling.
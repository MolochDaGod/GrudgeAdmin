# Workspace

## Overview

This project is a pnpm workspace monorepo utilizing TypeScript, focused on developing an ARPG game (`artifacts/arpg-game`) with a server-side API (`artifacts/api-server`). The game is pivoting towards a survival genre, featuring 3D graphics, a robust combat system, character progression, and cloud-based save functionality. The API server provides essential services like cloud saves and an asset bridge for managing game assets across different storage solutions. The overall goal is to deliver a feature-rich, performant, and scalable online survival ARPG experience.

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
- **D1 Schema:** `assets`, `asset_tags`, `bridge_events`, bootstrapped on API server boot.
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